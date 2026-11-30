import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../config/database.service.js';
import type { OwnerFeedbackDto, OwnerFeedbackStatusDto } from './owner-feedback.dto.js';
@Injectable()
export class OwnerFeedbackService {
  constructor(
    private readonly config: ConfigService,
    private readonly db: DatabaseService,
  ) {}
  private assertPreview() {
    if (
      this.config.get<string>('APP_ENVIRONMENT') !== 'preview' ||
      !this.config.get<boolean>('PREVIEW_ACCESS_ENABLED')
    )
      throw new ForbiddenException(
        'Owner feedback collection is available only in the protected preview environment.',
      );
  }
  async submit(dto: OwnerFeedbackDto) {
    this.assertPreview();
    const result = await this.db.query<{ id: string; created_at: Date }>(
      `INSERT INTO owner_preview_feedback(review_release,reviewer_name,overall_rating,review_areas,what_works,changes_requested,additions_requested,priority,launch_recommendation,page_url) VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10) RETURNING id,created_at`,
      [
        dto.reviewRelease,
        dto.reviewerName.trim(),
        dto.overallRating,
        JSON.stringify(dto.reviewAreas),
        dto.whatWorks?.trim() || null,
        dto.changesRequested?.trim() || null,
        dto.additionsRequested?.trim() || null,
        dto.priority,
        dto.launchRecommendation,
        dto.pageUrl ?? null,
      ],
    );
    return {
      ok: true,
      feedbackId: result.rows[0].id,
      submittedAt: result.rows[0].created_at,
      workflowStatus: 'NEW',
      message: 'Thank you. Your review was saved for the final launch adjustment list.',
    };
  }
  async list() {
    this.assertPreview();
    const result = await this.db.query(
      `SELECT id,review_release,reviewer_name,overall_rating,review_areas,what_works,changes_requested,additions_requested,priority,launch_recommendation,page_url,workflow_status,staff_notes,created_at FROM owner_preview_feedback ORDER BY CASE priority WHEN 'LAUNCH_BLOCKER' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END,created_at DESC LIMIT 200`,
    );
    return { items: result.rows };
  }
  async updateStatus(id: string, dto: OwnerFeedbackStatusDto) {
    this.assertPreview();
    const result = await this.db.query(
      `UPDATE owner_preview_feedback SET workflow_status=$2,staff_notes=$3,reviewed_at=now(),updated_at=now() WHERE id=$1 RETURNING id,workflow_status,staff_notes,reviewed_at`,
      [id, dto.workflowStatus, dto.staffNotes?.trim() || null],
    );
    if (!result.rowCount) throw new NotFoundException('Feedback item not found.');
    return { ok: true, item: result.rows[0] };
  }
}
