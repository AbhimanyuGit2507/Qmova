import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Observable } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { BRANCH_RECORD_KEY } from './branch-scope.decorator';
import { getBranchScope, type BranchScopedUser } from './branch-scope.util';
import {
  allAtBranches,
  BRANCH_FIELDS,
  type BranchRecordKind,
} from './branch-records';

/** Free text and forms: names in there are answers, not our own ids. */
const ANSWERS = new Set(['formData', 'metadata', 'media', 'content']);
const DEEPEST = 6;

/**
 * Runs on every route. Someone limited to some branches is refused as soon as
 * a request names anything of another branch: the branch itself, or a booking,
 * visit, line, service, team member, room, payment and so on that belongs to
 * it. Records shared by all branches pass, and unknown ids are left to the
 * route, which answers "not found".
 *
 * A route whose address has an id of its own (`:id`) says what it is with
 * `@BranchRecord`. `every-route.spec.ts` fails for a route that doesn't.
 */
@Injectable()
export class BranchAccessInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<{
      user?: BranchScopedUser;
      params?: Record<string, unknown>;
      query?: unknown;
      body?: unknown;
    }>();
    // Without a user the route is public, and shows only what is public.
    if (!req.user?.tenantId) return next.handle();
    const scope = getBranchScope(req.user);
    if (scope.all) return next.handle();

    const named = new Map<BranchRecordKind, Set<string>>();
    const params = this.reflector.getAllAndOverride<
      Record<string, BranchRecordKind | null> | undefined
    >(BRANCH_RECORD_KEY, [context.getHandler(), context.getClass()]);
    for (const [param, value] of Object.entries(req.params ?? {})) {
      const kind =
        params?.[param] === undefined ? BRANCH_FIELDS[param] : params[param];
      if (kind) this.add(named, kind, param, value);
    }
    this.collect(named, req.query, 0);
    this.collect(named, req.body, 0);

    if (
      !(await allAtBranches(
        this.prisma,
        req.user.tenantId,
        scope.locationIds,
        named,
      ))
    ) {
      throw new ForbiddenException('You do not have access to this branch.');
    }
    return next.handle();
  }

  private collect(
    named: Map<BranchRecordKind, Set<string>>,
    part: unknown,
    depth: number,
  ) {
    if (!part || typeof part !== 'object' || Buffer.isBuffer(part)) return;
    if (depth > DEEPEST) return;
    for (const [key, value] of Object.entries(part)) {
      if (Object.hasOwn(BRANCH_FIELDS, key))
        this.add(named, BRANCH_FIELDS[key], key, value);
      else if (!ANSWERS.has(key)) this.collect(named, value, depth + 1);
    }
  }

  private add(
    named: Map<BranchRecordKind, Set<string>>,
    kind: BranchRecordKind,
    name: string,
    value: unknown,
  ) {
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one === undefined || one === null) continue;
      // Anything but text would be read as a filter further on.
      if (typeof one !== 'string')
        throw new BadRequestException(`${name} must be text.`);
      const ids = named.get(kind) ?? new Set<string>();
      // Some lists are sent as one text with commas.
      one
        .split(',')
        .map((id) => id.trim())
        .filter((id) => id && !NO_CHOICE.has(id))
        .forEach((id) => ids.add(id));
      named.set(kind, ids);
    }
  }
}

/** What a filter sends for "everything"; the route narrows that itself. */
const NO_CHOICE = new Set(['all', 'undefined', 'null']);
