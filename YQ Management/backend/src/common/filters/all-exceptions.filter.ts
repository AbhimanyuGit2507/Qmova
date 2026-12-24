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
import { Request, Response } from 'express';

/** Database errors that mean "someone else changed this", not a server fault. */
const PRISMA_CONFLICTS: Record<string, string> = {
  P2025:
    'This record was changed or removed by someone else. Refresh and try again.',
  P2002: 'A record with these details already exists.',
  P2003: 'This record is still used elsewhere and cannot be removed.',
  P2034: 'This was changed at the same time by someone else. Please try again.',
};

/** Pool exhaustion / transaction timeouts: the service is busy, not broken. */
const BUSY_CODES = new Set(['P2024', 'P2028']);
const BUSY_MESSAGE_RE =
  /Transaction already closed|Unable to start a transaction|timeout exceeded when trying to connect|Timed out fetching a new connection|Transaction API error/i;

export function isDbBusyError(exception: unknown): boolean {
  if (!(exception instanceof Error)) return false;
  const code = (exception as any).code;
  if (typeof code === 'string' && BUSY_CODES.has(code)) return true;
  return BUSY_MESSAGE_RE.test(exception.message || '');
}

/** A 402 says how much is owed, so the desk can collect it on the spot. */
function paymentDue(exception: unknown, status: number) {
  if (status !== 402 || !(exception instanceof HttpException)) return {};
  const res = exception.getResponse() as any;
  return { amountDue: res?.amountDue, currency: res?.currency };
}

/** The newer record, so the editor can show both versions. Never logged. */
function newerRecord(exception: unknown) {
  if (!(exception instanceof HttpException)) return {};
  const res = exception.getResponse() as { code?: string; current?: unknown };
  return res?.code === 'RECORD_CHANGED' ? { current: res.current } : {};
}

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

    // Already answered, for example by a guard that sent the person elsewhere.
    if (ctx.getResponse<Response>().headersSent) return;

    let httpStatus = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let stack = undefined;
    let code: string | undefined;
    let busy = false;
    let badInput = false;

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
      if (typeof res === 'object' && (res as any)?.code) {
        code = String((res as any).code);
      }
      stack = exception.stack;
    } else if (exception instanceof Error) {
      message = exception.message;
      stack = exception.stack;
      if (isDbBusyError(exception)) {
        busy = true;
        httpStatus = HttpStatus.SERVICE_UNAVAILABLE;
        message = 'The service is busy. Please try again in a moment.';
      }
      const prismaCode = (exception as any).code;
      const known =
        typeof prismaCode === 'string' && PRISMA_CONFLICTS[prismaCode];
      if (known && !busy) {
        httpStatus = HttpStatus.CONFLICT;
        message = known;
      }
      // What was sent does not fit the record. The details stay in the logs.
      if (
        exception.name === 'PrismaClientValidationError' &&
        request.method !== 'GET'
      ) {
        httpStatus = HttpStatus.BAD_REQUEST;
        badInput = true;
      }
    } else {
      message = String(exception);
    }

    // Raw internal errors (SQL, stack details) stay in the logs, not the response.
    const publicMessage = badInput
      ? 'Some details are missing or not valid. Check them and try again.'
      : busy
        ? message
        : httpStatus >= 500 && process.env.NODE_ENV === 'production'
          ? 'Something went wrong. Please try again.'
          : message;

    const responseBody = {
      statusCode: httpStatus,
      timestamp: new Date().toISOString(),
      path: httpAdapter.getRequestUrl(ctx.getRequest()),
      message: publicMessage,
      ...(code ? { code } : {}),
      ...paymentDue(exception, httpStatus),
      ...newerRecord(exception),
    };

    // Determine log level based on status code
    const level = httpStatus >= 500 || badInput ? 'ERROR' : 'WARN';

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

    // Attempt to log to DB, fallback to terminal if DB fails. When the pool
    // is the problem, don't queue yet another query behind it.
    try {
      if (busy) throw new Error('db busy: skipping SystemLog write');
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

    // The visitor may have gone while the log was written.
    if (ctx.getResponse<Response>().headersSent) return;
    if (busy) {
      httpAdapter.setHeader(ctx.getResponse(), 'Retry-After', '2');
    }
    httpAdapter.reply(ctx.getResponse(), responseBody, httpStatus);
  }
}
