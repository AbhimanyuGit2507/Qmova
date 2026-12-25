import { copilotCaller } from './copilot-access';
import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  Req,
  Res,
  UseGuards,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CopilotService, ChatMessageDto } from './copilot.service';
import { DraftsService } from './drafts/drafts.service';

@UseGuards(JwtAuthGuard)
@Controller('copilot')
export class CopilotController {
  constructor(
    private readonly copilotService: CopilotService,
    private readonly draftsService: DraftsService,
  ) {}

  private checkSuperAdmin(req: any) {
    if (req.user?.role !== 'SUPER_ADMIN') {
      throw new UnauthorizedException('Access denied. Super Admin only.');
    }
  }

  private checkCanManageCopilot(req: any) {
    const role = String(req.user?.role || '');
    if (role === 'STAFF') {
      throw new ForbiddenException(
        'Only managers, admins, and owners can apply or manage Copilot changes.',
      );
    }
  }

  @Post('chat')
  async chat(@Req() req: any, @Body() body: ChatMessageDto) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.copilotService.processChat(
      tenantId,
      userId,
      body,
      undefined,
      copilotCaller(req.user),
    );
  }

  @Post('chat/stream')
  async chatStream(
    @Req() req: Request & { user: any },
    @Res() res: Response,
    @Body() body: ChatMessageDto,
  ) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    req.on('close', () => {
      closed = true;
    });

    const writeEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const result = await this.copilotService.streamChat(
        tenantId,
        userId,
        body,
        writeEvent,
        copilotCaller(req.user),
      );
      writeEvent({ type: 'done', ...result });
    } catch (err: any) {
      writeEvent({
        type: 'error',
        message: err?.message || 'Copilot request failed',
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  @Get('threads')
  async getThreads(@Req() req: any) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.copilotService.getThreads(tenantId, userId);
  }

  @Get('threads/:id/messages')
  async getMessages(@Req() req: any, @Param('id') threadId: string) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.copilotService.getMessages(tenantId, userId, threadId);
  }

  @Delete('threads/:id')
  async deleteThread(@Req() req: any, @Param('id') threadId: string) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.copilotService.deleteThread(tenantId, userId, threadId);
  }

  @Get('drafts/pending')
  async getPendingDrafts(@Req() req: any) {
    this.checkCanManageCopilot(req);
    const tenantId = req.user.tenantId;
    return this.draftsService.getPendingDrafts(tenantId);
  }

  @Post('drafts/:id/confirm')
  async confirmDraft(@Req() req: any, @Param('id') draftId: string) {
    this.checkCanManageCopilot(req);
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    const res = await this.draftsService.confirmDraft(
      tenantId,
      userId,
      draftId,
      copilotCaller(req.user),
    );
    this.copilotService.invalidateTenantContext(tenantId);
    return res;
  }

  @Post('drafts/:id/undo')
  async undoDraft(@Req() req: any, @Param('id') draftId: string) {
    this.checkCanManageCopilot(req);
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    const res = await this.draftsService.undoDraft(
      tenantId,
      userId,
      draftId,
      copilotCaller(req.user),
    );
    this.copilotService.invalidateTenantContext(tenantId);
    return res;
  }

  @Post('drafts/:id/rollback')
  async rollbackDraft(@Req() req: any, @Param('id') draftId: string) {
    this.checkCanManageCopilot(req);
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    const res = await this.draftsService.undoDraft(
      tenantId,
      userId,
      draftId,
      copilotCaller(req.user),
    );
    this.copilotService.invalidateTenantContext(tenantId);
    return res;
  }

  @Post('drafts/:id/reject')
  async rejectDraft(@Req() req: any, @Param('id') draftId: string) {
    this.checkCanManageCopilot(req);
    const tenantId = req.user.tenantId;
    return this.draftsService.rejectDraft(tenantId, draftId);
  }

  // ── SUPER ADMIN STATS & QUOTA MANAGEMENT ─────────────────────────────────
  @Get('admin/stats')
  async getAdminStats(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.copilotService.getSuperAdminStats();
  }

  @Post('admin/tenant/:id/quota')
  async updateTenantQuota(
    @Req() req: any,
    @Param('id') tenantId: string,
    @Body() body: { monthlyTokenQuota?: number; monthlyRequestQuota?: number },
  ) {
    this.checkSuperAdmin(req);
    return this.copilotService.updateTenantQuota(tenantId, body);
  }
}
