import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  Req,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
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

  @Post('chat')
  async chat(@Req() req: any, @Body() body: ChatMessageDto) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.copilotService.processChat(tenantId, userId, body);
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
    return this.copilotService.getMessages(tenantId, threadId);
  }

  @Delete('threads/:id')
  async deleteThread(@Req() req: any, @Param('id') threadId: string) {
    const tenantId = req.user.tenantId;
    return this.copilotService.deleteThread(tenantId, threadId);
  }

  @Get('drafts/pending')
  async getPendingDrafts(@Req() req: any) {
    const tenantId = req.user.tenantId;
    return this.draftsService.getPendingDrafts(tenantId);
  }

  @Post('drafts/:id/confirm')
  async confirmDraft(@Req() req: any, @Param('id') draftId: string) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.draftsService.confirmDraft(tenantId, userId, draftId);
  }

  @Post('drafts/:id/undo')
  async undoDraft(@Req() req: any, @Param('id') draftId: string) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.draftsService.undoDraft(tenantId, userId, draftId);
  }

  @Post('drafts/:id/rollback')
  async rollbackDraft(@Req() req: any, @Param('id') draftId: string) {
    const tenantId = req.user.tenantId;
    const userId = req.user.id || req.user.userId;
    return this.draftsService.undoDraft(tenantId, userId, draftId);
  }

  @Post('drafts/:id/reject')
  async rejectDraft(@Req() req: any, @Param('id') draftId: string) {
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
