import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../config/database.service.js';

@Injectable()
export class CatalogService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  async potatoGreensAvailable(): Promise<boolean> {
    try {
      const result = await this.db.query<{ is_available: boolean }>(
        `SELECT is_available FROM catalog_live_availability WHERE product_slug='potato-greens'`,
      );
      if (result.rowCount) return result.rows[0].is_available;
    } catch (error: any) {
      if (error?.code !== '42P01') throw error;
    }
    return this.config.get<boolean>('POTATO_GREENS_AVAILABLE') ?? false;
  }

  async list() {
    const products = await this.db
      .query(`SELECT p.id,p.slug,p.name,p.short_description,p.long_description,p.requires_availability_approval,p.availability_message,
      COALESCE(a.is_available,CASE WHEN p.slug='potato-greens' THEN false ELSE true END) is_available,
      COALESCE(jsonb_agg(jsonb_build_object('id',v.id,'tier',v.tier,'traySize',v.tray_size,'price',v.price,'currency',v.currency,'sku',upper(p.slug||'-'||v.tier||'-'||v.tray_size)) ORDER BY v.tier,v.tray_size) FILTER(WHERE v.id IS NOT NULL),'[]'::jsonb) variants
      FROM catalog_products p JOIN catalog_product_variants v ON v.product_id=p.id AND v.is_active=true
      LEFT JOIN catalog_live_availability a ON a.product_slug=p.slug
      WHERE p.publication_status='ACTIVE' GROUP BY p.id,a.is_available ORDER BY p.photo_menu_page,p.name`);
    return { items: products.rows };
  }

  async setPotatoGreensAvailability(available: boolean) {
    const result = await this.db.query(
      `INSERT INTO catalog_live_availability(product_slug,is_available,updated_at) VALUES('potato-greens',$1,now()) ON CONFLICT(product_slug) DO UPDATE SET is_available=EXCLUDED.is_available,updated_at=now() RETURNING product_slug,is_available,updated_at`,
      [available],
    );
    return result.rows[0];
  }
}
