import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { hostname } from 'os';
import { join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { withRlsBypass } from '../prisma/with-tenant';
import { LOG_LEVELS, readLog } from './log-reader';
import type { LogLevel } from './log-reader';
import { maskText } from './mask-text';
import { DiagnosticsTokenGuard } from './metrics-token.guard';

export class LogQueryDto {
  @IsOptional()
  @IsIn(LOG_LEVELS)
  level?: LogLevel;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  since?: Date;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  context?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  contains?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

/**
 * Read-only support pages for finding out what went wrong in production
 * without a login on the server. Closed unless DIAGNOSTICS_TOKEN is set. They
 * never return payloads or request data, and text is masked.
 */
@Controller('health')
@UseGuards(DiagnosticsTokenGuard)
export class DiagnosticsController {
  constructor(private readonly prisma: PrismaService) {}

  /** This replica's log since it was last deployed; `server` tells which one. */
  @Get('logs')
  @Header('Cache-Control', 'no-store')
  async logs(@Query() query: LogQueryDto) {
    // Written by config/log-routing.ts.
    const file = join(process.cwd(), 'logs', 'system.log');
    return { server: hostname(), ...(await readLog(file, query)) };
  }

  /** How many outbox events are in each state, and why events failed. */
  @Get('outbox')
  @Header('Cache-Control', 'no-store')
  async outbox() {
    return withRlsBypass(this.prisma, async (tx) => {
      const states = await tx.outboxEvent.groupBy({
        by: ['status'],
        _count: true,
      });
      const failed = await tx.$queryRaw<
        { day: string; type: string; error: string | null; count: number }[]
      >`
        SELECT to_char("createdAt", 'YYYY-MM-DD') AS day, type,
               left(error, 300) AS error, count(*)::int AS count
        FROM "OutboxEvent"
        WHERE status = 'FAILED'
        GROUP BY 1, 2, 3
        ORDER BY 1 DESC, 4 DESC
        LIMIT 200`;
      return {
        states: Object.fromEntries(states.map((s) => [s.status, s._count])),
        failed: failed.map((f) => ({ ...f, error: maskText(f.error ?? '') })),
      };
    });
  }
}
