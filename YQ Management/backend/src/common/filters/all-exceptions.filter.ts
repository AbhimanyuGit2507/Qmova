import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { Request } from 'express';

/** Database errors that mean "someone else changed this", not a server fault. */
const PRISMA_CONFLICTS: Record<string, string> = {
  P2025:
    'This record was changed or removed by someone else. Refresh and try again.',
  P2002: 'A record with these details already exists.',
  P2003: 'This record is still used elsewhere and cannot be removed.',
  P2034: 'This was changed at the same time by someone else. Please try again.',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly prisma: PrismaService,
  ) {}

  async catch(exception: unknown, host: ArgumentsHost) {
    // In certain situations `httpAdapter` might not be available in the constructor method, thus we should resolve it here.
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();

    let httpStatus = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let stack = undefined;

    if (exception instanceof HttpException) {
      httpStatus = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else {
        const anyRes = res as any;
        message = Array.isArray(anyRes.message)
          ? anyRes.message.join(', ')
          : anyRes.message || JSON.stringify(res);
      }
      stack = exception.stack;
    } else if (exception instanceof Error) {
      message = exception.message;
      stack = exception.stack;
      const prismaCode = (exception as any).code;
      const known =
        typeof prismaCode === 'string' && PRISMA_CONFLICTS[prismaCode];
      if (known) {
        httpStatus = HttpStatus.CONFLICT;
        message = known;
      }
    } else {
      message = String(exception);
    }

    // Raw internal errors (SQL, stack details) stay in the logs, not the response.
    const publicMessage =
      httpStatus >= 500 && process.env.NODE_ENV === 'production'
        ? 'Something went wrong. Please try again.'
        : message;

    const responseBody = {
      statusCode: httpStatus,
      timestamp: new Date().toISOString(),
      path: httpAdapter.getRequestUrl(ctx.getRequest()),
      message: publicMessage,
    };

    // Determine log level based on status code
    const level = httpStatus >= 500 ? 'ERROR' : 'WARN';

    // Extract tenant info if present
    const user = (request as any).user;
    const tenantId = user?.tenantId || request.body?.tenantId || null;

    const contextPayload = {
      url: request.url,
      method: request.method,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
      userId: user?.id || user?.userId,
      query: request.query,
    };

    // Attempt to log to DB, fallback to terminal if DB fails
    try {
      await this.prisma.systemLog.create({
        data: {
          level,
          message,
          stackTrace: stack,
          context: contextPayload,
          tenantId,
        },
      });
    } catch (dbError) {
      this.logger.error('Failed to write to SystemLog table', dbError);
    }

    if (level === 'ERROR') {
      this.logger.error(`${request.method} ${request.url} - ${message}`, stack);
    } else {
      this.logger.warn(`${request.method} ${request.url} - ${message}`);
    }

    httpAdapter.reply(ctx.getResponse(), responseBody, httpStatus);
  }
}
