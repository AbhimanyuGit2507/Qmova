import {
  BadRequestException,
  Injectable,
  NestMiddleware,
} from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

/**
 * Words the database client reads as commands when they sit inside a value.
 * None of our own pages sends them.
 */
const WRITES = new Set([
  'connect',
  'connectOrCreate',
  'create',
  'createMany',
  'createManyAndReturn',
  'delete',
  'deleteMany',
  'disconnect',
  'set',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
]);
const FILTERS = new Set([
  'contains',
  'endsWith',
  'equals',
  'gt',
  'gte',
  'in',
  'lt',
  'lte',
  'not',
  'notIn',
  'startsWith',
]);

/** Answers of payment and message providers: their shape is theirs, and each is checked by its signature. */
const FROM_PROVIDERS =
  /\/(webhook|meta-webhook|stripe-webhook|simulate-webhook|ses-sns)(\/|$)/;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isCommand = (key: string, value: unknown) =>
  WRITES.has(key) &&
  (isObject(value) || (Array.isArray(value) && value.some(isObject)));

function hasCommand(value: unknown, depth = 0): boolean {
  if (typeof value !== 'object' || value === null) return false;
  // Deeper than any form of ours; the database would not accept it either.
  if (depth > 40) return true;
  if (Array.isArray(value)) return value.some((v) => hasCommand(v, depth + 1));
  return Object.entries(value).some(
    ([key, v]) => isCommand(key, v) || isFilter(v) || hasCommand(v, depth + 1),
  );
}

/** `{ "code": { "not": "" } }` in the place of a plain value. */
function isFilter(value: unknown): boolean {
  if (!isObject(value)) return false;
  // `mode` only says how another word compares; alone it is a plain setting.
  const words = Object.keys(value).filter((key) => key !== 'mode');
  return words.length > 0 && words.every((key) => FILTERS.has(key));
}

/** True when a request carries database commands where plain data belongs. */
export const carriesDatabaseCommands = (input: unknown): boolean =>
  hasCommand(input);

/**
 * A second lock behind the input classes: a route that forgot its class can
 * still never hand a command to the database.
 */
@Injectable()
export class PlainInputMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    if (
      !FROM_PROVIDERS.test(req.path) &&
      (carriesDatabaseCommands(req.body) || carriesDatabaseCommands(req.query))
    ) {
      throw new BadRequestException('This request could not be read.');
    }
    next();
  }
}
