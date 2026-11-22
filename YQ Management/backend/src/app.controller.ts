import { Controller, Get, Param } from '@nestjs/common';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  getHealth() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('workspace/invite-preview/:code')
  async previewWorkspaceInvite(@Param('code') code: string) {
    if (!code) return { valid: false };
    const invitation = await this.prisma.invitation.findFirst({
      where: { code: code.toUpperCase(), used: false },
      include: { tenant: true },
    });

    if (!invitation) return { valid: false };
    if (invitation.expiresAt && invitation.expiresAt < new Date()) {
      return { valid: false, reason: 'EXPIRED' };
    }
    if (invitation.usedCount >= invitation.maxUses) {
      return { valid: false, reason: 'MAX_USES' };
    }

    return {
      valid: true,
      workspaceName: invitation.tenant?.name || 'A Workspace',
      role: invitation.role,
      code: invitation.code,
      email: invitation.email,
    };
  }
}
