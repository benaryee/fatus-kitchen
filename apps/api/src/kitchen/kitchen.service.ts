import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { mayTransitionKitchenStage, type KitchenStage } from '@fatu/domain';
import { DatabaseService } from '../config/database.service.js';
import type {
  BatchAllocationDto,
  BatchReleaseDto,
  KitchenFlagsDto,
  KitchenStatusDto,
  ProductionBatchDto,
  TemperatureLogDto,
} from './kitchen.dto.js';

@Injectable()
export class KitchenService {
  constructor(private readonly db: DatabaseService) {}

  async list(stage?: string) {
    const values: unknown[] = [];
    const where = stage ? (values.push(stage), 'WHERE k.stage=$1') : '';
    const result = await this.db.query(
      `SELECT k.*,s.order_number,s.payment_verification_state,s.paid_at,c.customer_preferences,c.dispatch_payload FROM kitchen_queue_records k JOIN order_operational_state s USING(order_id) JOIN order_cart_snapshots c USING(order_id) ${where} ORDER BY k.priority ASC,k.queued_at ASC`,
      values,
    );
    return { items: result.rows, fulfillmentMode: 'EMAIL_AND_DASHBOARD' };
  }

  async listBatches(status?: string) {
    const result = await this.db.query(
      `SELECT b.*,COALESCE((SELECT jsonb_agg(t ORDER BY t.measured_at DESC) FROM batch_temperature_logs t WHERE t.production_batch_id=b.id),'[]'::jsonb) temperature_logs,COALESCE((SELECT count(*)::int FROM order_item_batch_allocations a WHERE a.production_batch_id=b.id),0) allocation_count FROM production_batches b WHERE ($1::text IS NULL OR b.status::text=$1) ORDER BY b.created_at DESC LIMIT 200`,
      [status ?? null],
    );
    return { items: result.rows };
  }

  async traceability(kitchenRecordId: string) {
    const record = await this.db.query<{ order_id: string }>(
      `SELECT order_id FROM kitchen_queue_records WHERE id=$1`,
      [kitchenRecordId],
    );
    if (!record.rowCount) throw new NotFoundException('Kitchen record not found.');
    const items = await this.db.query(
      `SELECT i.id,i.product_name_snapshot,i.sku_snapshot,i.quantity,a.customer_allergy_text,a.risk_level,a.review_status,COALESCE((SELECT jsonb_agg(jsonb_build_object('allocationId',x.id,'batchId',b.id,'lotCode',b.traceability_lot_code,'batchStatus',b.status,'freezeCompletedAt',b.freeze_completed_at,'useByDate',b.use_by_date,'quantityAllocated',x.quantity_allocated,'packageIdentifier',x.package_identifier)) FROM order_item_batch_allocations x JOIN production_batches b ON b.id=x.production_batch_id WHERE x.order_item_id=i.id),'[]'::jsonb) allocations FROM order_items i LEFT JOIN order_item_allergy_declarations a ON a.order_item_id=i.id WHERE i.order_id=$1 ORDER BY i.created_at`,
      [record.rows[0].order_id],
    );
    return { orderId: record.rows[0].order_id, items: items.rows };
  }

  async changeStage(id: string, dto: KitchenStatusDto) {
    return this.db.transaction(async (client) => {
      const current = await client.query<{ stage: KitchenStage; order_id: string }>(
        `SELECT stage,order_id FROM kitchen_queue_records WHERE id=$1 FOR UPDATE`,
        [id],
      );
      if (!current.rowCount) throw new NotFoundException('Kitchen record not found.');
      if (!mayTransitionKitchenStage(current.rows[0].stage, dto.stage))
        throw new BadRequestException(`Cannot move ${current.rows[0].stage} to ${dto.stage}.`);
      if (dto.stage === 'DISPATCHED' || dto.stage === 'COMPLETED') {
        const missing = await client.query<{ count: string }>(
          `SELECT count(*)::text count FROM order_items i WHERE i.order_id=$1 AND NOT EXISTS(SELECT 1 FROM order_item_batch_allocations a JOIN production_batches b ON b.id=a.production_batch_id WHERE a.order_item_id=i.id AND b.status='RELEASED' AND b.freeze_completed_at IS NOT NULL AND b.use_by_date IS NOT NULL)`,
          [current.rows[0].order_id],
        );
        if (Number(missing.rows[0].count) > 0)
          throw new BadRequestException(
            'Every order item requires an allocation to a released, frozen batch with a use-by date before dispatch.',
          );
      }
      const orderStatus = dto.stage === 'DISPATCHED' ? 'SHIPPED' : dto.stage;
      const previous = await client.query<{ status: string }>(
        `SELECT status::text FROM orders WHERE id=$1 FOR UPDATE`,
        [current.rows[0].order_id],
      );
      await client.query(
        `UPDATE kitchen_queue_records SET stage=$2,started_at=CASE WHEN $2='PREPARING' THEN COALESCE(started_at,now()) ELSE started_at END,completed_at=CASE WHEN $2='COMPLETED' THEN now() ELSE completed_at END,updated_at=now() WHERE id=$1`,
        [id, dto.stage],
      );
      await client.query(
        `UPDATE orders SET status=$2::order_status,updated_at=now() WHERE id=$1 AND $2 IN ('PREPARING','READY','SHIPPED','COMPLETED','ON_HOLD')`,
        [current.rows[0].order_id, orderStatus],
      );
      await client.query(
        `INSERT INTO kitchen_status_history(kitchen_record_id,from_stage,to_stage,changed_by,note) VALUES($1,$2,$3,$4,$5)`,
        [id, current.rows[0].stage, dto.stage, dto.staffUserId ?? null, dto.note ?? null],
      );
      await client.query(
        `INSERT INTO order_status_history(order_id,previous_status,new_status,changed_by_user_id,reason) VALUES($1,$2::order_status,$3::order_status,$4,$5)`,
        [
          current.rows[0].order_id,
          previous.rows[0]?.status ?? null,
          orderStatus,
          dto.staffUserId ?? null,
          dto.note ?? null,
        ],
      );
      return { ok: true, from: current.rows[0].stage, to: dto.stage };
    });
  }

  async flags(id: string, dto: KitchenFlagsDto) {
    const result = await this.db.query(
      `UPDATE kitchen_queue_records SET rush_requested=COALESCE($2,rush_requested),capacity_warning=COALESCE($3,capacity_warning),priority=COALESCE($4,priority),updated_at=now() WHERE id=$1 RETURNING *`,
      [id, dto.rushRequested ?? null, dto.capacityWarning ?? null, dto.priority ?? null],
    );
    if (!result.rowCount) throw new NotFoundException('Kitchen record not found.');
    return result.rows[0];
  }

  async createBatch(dto: ProductionBatchDto) {
    const result = await this.db.query(
      `INSERT INTO production_batches(traceability_lot_code,recipe_name_snapshot,planned_quantity,unit,status,prepared_by_user_id) VALUES($1,$2,$3,$4,'PLANNED',$5) RETURNING *`,
      [
        dto.lotCode.trim(),
        dto.recipeName.trim(),
        dto.plannedQuantity,
        dto.unit.trim(),
        dto.preparedByUserId ?? null,
      ],
    );
    return result.rows[0];
  }

  async addTemperature(batchId: string, dto: TemperatureLogDto) {
    if (!dto.withinLimit && !dto.correctiveAction?.trim())
      throw new BadRequestException('Corrective action is required when a temperature is outside limits.');
    const result = await this.db.query(
      `INSERT INTO batch_temperature_logs(production_batch_id,event_type,measured_temperature_f,measured_at,equipment_id,recorded_by_user_id,within_limit,corrective_action) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        batchId,
        dto.eventType,
        dto.measuredTemperatureF,
        dto.measuredAt,
        dto.equipmentId ?? null,
        dto.recordedByUserId,
        dto.withinLimit,
        dto.correctiveAction ?? null,
      ],
    );
    return result.rows[0];
  }

  async allocate(batchId: string, dto: BatchAllocationDto) {
    const batch = await this.db.query<{ status: string }>(
      `SELECT status FROM production_batches WHERE id=$1`,
      [batchId],
    );
    if (!batch.rowCount) throw new NotFoundException('Production batch not found.');
    if (batch.rows[0].status !== 'RELEASED')
      throw new BadRequestException('Only released batches may be allocated to an order item.');
    const result = await this.db.query(
      `INSERT INTO order_item_batch_allocations(order_item_id,production_batch_id,quantity_allocated,package_identifier,packed_at,packed_by_user_id) VALUES($1,$2,$3,$4,now(),$5) RETURNING *`,
      [
        dto.orderItemId,
        batchId,
        dto.quantityAllocated,
        dto.packageIdentifier.trim(),
        dto.packedByUserId ?? null,
      ],
    );
    return result.rows[0];
  }

  async releaseBatch(batchId: string, dto: BatchReleaseDto) {
    const prepared = new Date(dto.preparedAt);
    const start = new Date(dto.freezeStartedAt);
    const completed = new Date(dto.freezeCompletedAt);
    const useBy = new Date(`${dto.useByDate}T00:00:00Z`);
    if (
      [prepared, start, completed, useBy].some((value) => Number.isNaN(value.getTime())) ||
      start < prepared ||
      completed < start ||
      useBy <= completed
    )
      throw new BadRequestException('Preparation, freezing, and use-by chronology is invalid.');
    const freezeLog = await this.db.query<{ count: string }>(
      `SELECT count(*)::text count FROM batch_temperature_logs WHERE production_batch_id=$1 AND event_type='FREEZE' AND within_limit=true`,
      [batchId],
    );
    if (Number(freezeLog.rows[0].count) < 1)
      throw new BadRequestException(
        'At least one in-limit freezing temperature log is required before release.',
      );
    const result = await this.db.query(
      `UPDATE production_batches SET status='RELEASED',prepared_at=$2,freeze_started_at=$3,freeze_completed_at=$4,best_if_used_by_date=$5,use_by_date=$6,released_by_user_id=$7,released_at=now(),updated_at=now() WHERE id=$1 AND status<>'DISPOSED' RETURNING *`,
      [
        batchId,
        dto.preparedAt,
        dto.freezeStartedAt,
        dto.freezeCompletedAt,
        dto.bestIfUsedByDate ?? null,
        dto.useByDate,
        dto.releasedByUserId,
      ],
    );
    if (!result.rowCount) throw new NotFoundException('Production batch not found or cannot be released.');
    return result.rows[0];
  }
}
