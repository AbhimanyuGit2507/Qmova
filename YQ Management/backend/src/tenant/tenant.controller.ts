import { resolveTvPrivacyMode } from '../common/privacy.util';
import {
  Controller,
  Post,
  Body,
  Get,
  Patch,
  UseGuards,
  Req,
  Param,
  Delete,
  Query,
  BadRequestException,
  ForbiddenException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ChangeIndustryDto } from './dto/change-industry.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { kioskKey } from '../common/kiosk-key';
import { TenantService } from './tenant.service';
import { stripTenantSecrets } from './tenant-secrets';
import { CustomDomainService } from './custom-domain.service';
import { SetupStatusService } from './setup-status.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { getBranchScope } from '../membership/branch-scope.util';

@Controller('tenant')
export class TenantController {
  constructor(
    private readonly tenantService: TenantService,
    private readonly customDomainService: CustomDomainService,
    private readonly setupStatus: SetupStatusService,
  ) {}

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @Post()
  async createTenant(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; subdomain: string; branding?: any },
  ) {
    return this.tenantService.createTenant(body);
  }

  // SECURITY: cross-tenant listing is platform-admin only. OWNER was
  // previously allowed here and could enumerate every tenant.
  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN)
  @Get()
  async getAllTenants(@Req() req: AuthenticatedRequest) {
    return this.tenantService.getAllTenants();
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER)
  @Get('export')
  async exportData(@Req() req: AuthenticatedRequest) {
    // Only OWNER or SUPER_ADMIN can export
    return this.tenantService.exportData(req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Get('me')
  async getMyTenant(@Req() req: AuthenticatedRequest) {
    // Every role reads this; never send credential columns back.
    // The settings form checks GET /whatsapp/meta/health `configured` instead.
    const tenant = stripTenantSecrets(
      await this.tenantService.getTenantById(req.user.tenantId),
    );
    const branches = getBranchScope(req.user);
    const mine = (id?: string | null) =>
      branches.all || !id || branches.locationIds.includes(id);
    return {
      ...tenant,
      locations: tenant.locations.filter(({ id }) => mine(id)),
      services: tenant.services.filter(({ locationId }) => mine(locationId)),
      queues: tenant.queues.filter(({ locationId }) => mine(locationId)),
      aiAvailable: Boolean(
        process.env.GEMINI_API_KEY ||
        process.env.GROQ_API_KEY ||
        process.env.OPENROUTER_API_KEY,
      ),
    };
  }

  /** Feeds the setup guide: which features work, read from the real data. */
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER)
  @Get('me/setup-status')
  getSetupStatus(@Req() req: AuthenticatedRequest) {
    return this.setupStatus.forTenant(req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-staff-view')
  @Patch('me/staff-view')
  async updateMyStaffView(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      staffViewLayout?: {
        version?: number;
        templates?: any[];
        assignments?: Record<string, string>;
      };
    },
  ) {
    return this.tenantService.updateStaffViewLayout(
      req.user.tenantId,
      (body?.staffViewLayout ?? body) as {
        version?: number;
        templates?: any[];
        assignments?: Record<string, string>;
      },
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-staff-view')
  @Patch('me/staff-view/assignment')
  async assignMyStaffViewTemplate(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: { staffId: string; userId?: string; templateId?: string | null },
  ) {
    return this.tenantService.assignStaffDeskTemplate(req.user.tenantId, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Patch(':id')
  async updateTenant(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateTenantDto,
  ) {
    // SECURITY: OWNER can only update their own tenant.
    // SUPER_ADMIN can update any tenant.
    const targetId = id === 'me' ? req.user.tenantId : id;
    if (req.user.role !== Role.SUPER_ADMIN && targetId !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only update your own tenant.',
      );
    }
    return stripTenantSecrets(
      await this.tenantService.updateTenant(targetId, body),
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER)
  @Get(':id/industry-migration-preview')
  async getIndustryMigrationPreview(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only inspect your own workspace.',
      );
    }
    return this.tenantService.getIndustryMigrationPreview(id);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER)
  @Post(':id/change-industry')
  async changeIndustry(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ChangeIndustryDto,
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only change industry for your own workspace.',
      );
    }
    return this.tenantService.changeIndustry(id, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Post(':id/logo')
  @UseInterceptors(
    FileInterceptor('logo', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  async uploadLogo(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException('You can only change your own business.');
    }
    if (!file) throw new BadRequestException('Choose a picture first.');
    return this.tenantService.uploadLogo(
      id,
      file,
      // Never the address the request claims to come from.
      process.env.BACKEND_PUBLIC_URL ||
        process.env.BACKEND_URL ||
        `${req.protocol}://${req.get('host')}`,
    );
  }

  /** Always 200: whether a portal address can be used. Own address counts as free. */
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get('subdomain-available')
  async subdomainAvailable(
    @Query('subdomain') subdomain: string,
    @Req() req: { user?: { tenantId?: string } },
  ) {
    return this.tenantService.subdomainAvailability(
      subdomain,
      req.user?.tenantId,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  @Get('kiosk-key')
  getKioskKey(@Req() req: AuthenticatedRequest) {
    return { key: kioskKey(req.user.tenantId) };
  }

  // Public endpoint for custom domain routing lookup (must come before :subdomain)
  @Get('public/by-host')
  async getPublicTenantByHost(@Query('host') host: string) {
    return this.tenantService.getTenantByPortalHost(host);
  }

  // Public HTTP challenge probe for 1-record DNS verification
  @Get('public/domain-challenge')
  async getDomainChallenge(@Query('host') host: string) {
    const match = await this.customDomainService.getChallengeTokenForHost(host);
    if (!match) {
      return { ok: false, token: null };
    }
    return { ok: true, token: match.token, domain: match.domain };
  }

  // Public endpoint for customer portal subdomain routing
  @Get('public/:subdomain')
  async getPublicTenant(@Param('subdomain') subdomain: string) {
    return this.tenantService.getTenantBySubdomain(subdomain);
  }

  // Public endpoint for TV display to fetch TTS config by tenantId
  @Get('public/id/:tenantId')
  async getPublicTenantById(@Param('tenantId') tenantId: string) {
    const tenant = await this.tenantService.getTenantById(tenantId);
    // Only expose safe, public fields for the TV display
    const tvPrivacyMode = resolveTvPrivacyMode(tenant);

    return {
      id: tenant?.id,
      name: tenant?.name,
      branding: tenant?.branding,
      subdomain: tenant?.subdomain,
      customPortalDomain:
        tenant?.customPortalDomainStatus === 'VERIFIED'
          ? tenant?.customPortalDomain
          : null,
      customPortalDomainVerified:
        tenant?.customPortalDomainStatus === 'VERIFIED',
      customerExperience: tenant?.customerExperience,
      strictPrivacyMode: tenant?.strictPrivacyMode,
      selfServeModeEnabled: tenant?.selfServeModeEnabled,
      locations: tenant?.locations,
      tvPrivacyMode,
      planFeatures: (tenant as any)?.planFeatures,
      isPaused: (tenant as any)?.isPaused,
    };
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Get(':id/custom-domain')
  async getCustomDomainStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only view your own domain settings.',
      );
    }
    return this.customDomainService.getStatus(id);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Post(':id/custom-domain')
  async connectCustomDomain(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { domain: string },
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only update your own domain settings.',
      );
    }
    return this.customDomainService.connectDomain(
      id,
      body?.domain || '',
      req.user.role === Role.SUPER_ADMIN,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Post(':id/custom-domain/verify')
  async verifyCustomDomain(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only verify your own domain settings.',
      );
    }
    return this.customDomainService.verifyDomain(
      id,
      req.user.role === Role.SUPER_ADMIN,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Delete(':id/custom-domain')
  async disconnectCustomDomain(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (req.user.role !== Role.SUPER_ADMIN && id !== req.user.tenantId) {
      throw new ForbiddenException(
        'Forbidden: You can only remove your own domain settings.',
      );
    }
    await this.customDomainService.disconnectDomain(id);
    return { success: true };
  }

  // Public endpoint for live TV display recently called history for an entire tenant
  @Get('public/:tenantId/recently-called')
  async getTenantRecentlyCalledTokens(
    @Param('tenantId') tenantId: string,
    @Query('locationId') locationId?: string,
    @Query('serviceId') serviceId?: string,
    @Query('department') department?: string,
  ) {
    return this.tenantService.getTenantRecentlyCalledTokens(tenantId, {
      locationId,
      serviceId,
      department,
    });
  }

  // Public endpoint for live TV display upcoming waiting queue tokens
  @Get('public/:tenantId/upcoming-tokens')
  async getTenantUpcomingTokens(
    @Param('tenantId') tenantId: string,
    @Query('locationId') locationId?: string,
    @Query('serviceId') serviceId?: string,
    @Query('department') department?: string,
  ) {
    return this.tenantService.getTenantUpcomingTokens(tenantId, {
      locationId,
      serviceId,
      department,
    });
  }
}
