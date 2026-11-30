import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { DatabaseService } from '../config/database.service.js';
@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
  ) {}
  @Get() async check() {
    const started = Date.now();
    const redis = new Redis(this.config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });
    try {
      await Promise.all([this.db.query('SELECT 1'), redis.ping()]);
      return {
        status: 'ok',
        service: 'fatu-kitchen-api',
        database: 'ok',
        redis: 'ok',
        latencyMs: Date.now() - started,
        time: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'degraded',
        service: 'fatu-kitchen-api',
        database: 'unavailable-or-degraded',
        redis: 'unavailable-or-degraded',
        time: new Date().toISOString(),
      });
    } finally {
      redis.disconnect();
    }
  }
}
