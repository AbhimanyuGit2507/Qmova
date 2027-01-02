import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
  Logger,
  Type,
  ValidationPipe,
} from '@nestjs/common';
import { instanceToPlain } from 'class-transformer';
import type { Request } from 'express';

const logger = new Logger('CheckedBody');

const readBody = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): unknown =>
    ctx.switchToHttp().getRequest<Request>().body ?? {},
);

/** Checks the fields a class describes and leaves out the ones it does not. */
class KnownFieldsPipe extends ValidationPipe {
  constructor(private readonly shape: Type<object>) {
    super({
      whitelist: true,
      validateCustomDecorators: true,
      expectedType: shape,
      transform: true,
      // A "1" stays a "1": what a field may hold is up to its rules.
      transformOptions: { enableImplicitConversion: false },
    });
  }

  async transform(
    value: unknown,
    metadata: Parameters<ValidationPipe['transform']>[1],
  ) {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      throw new BadRequestException('Please send an object.');
    // Plain again, without the fields that were not sent: services ask
    // `'phone' in body`, and JSON columns only take plain objects.
    const checked = instanceToPlain(await super.transform(value, metadata), {
      exposeUnsetFields: false,
    });
    const extra = Object.keys(value ?? {}).filter((key) => !(key in checked));
    // Names only: a value can hold a customer's details.
    if (extra.length > 0) {
      logger.warn(
        `${this.shape.name}: left out ${extra.slice(0, 10).join(', ')}`,
      );
    }
    return checked;
  }
}

/**
 * The request body, checked against a class with rules. A wrong value is a 400.
 * A field the class does not know never reaches the service, but does not
 * refuse the request either: older pages and apps may still send it. New routes
 * can use a plain `@Body() dto: SomeDto`, which refuses unknown fields.
 */
export const CheckedBody = (shape: Type<object>): ParameterDecorator =>
  readBody(new KnownFieldsPipe(shape));

/**
 * A message from a provider (payments, WhatsApp, Amazon). Its signature is what
 * makes it trusted, and providers add fields without notice, so the handler
 * reads what it needs and treats all of it as possibly missing.
 */
export type ProviderPayload = any;
