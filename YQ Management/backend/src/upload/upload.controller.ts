import {
  Controller,
  Post,
  Get,
  Req,
  Res,
  Query,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
  UseGuards,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
  Injectable,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from './storage.service';

/** Like JwtAuthGuard, but lets anonymous requests through with no user. */
@Injectable()
class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(_err: any, user: any) {
    return user || null;
  }
}

const SAFE_SEGMENT = /^[A-Za-z0-9-]+$/;
const SAFE_FILE = /^[A-Za-z0-9-]+\.(png|jpe?g|webp|pdf)$/i;
const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

/**
 * Uploads.
 *
 * - `visibility=public` (catalog/menu images shown to customers) are stored
 *   under public/<tenantId>/ and served to anyone.
 * - Everything else (payment proofs, IDs, insurance cards) is PRIVATE:
 *   stored under proofs/<tenantId>/ and only served to authenticated staff
 *   of that tenant via GET /uploads/proofs/...
 *
 * Files go to local disk or S3/R2, depending on STORAGE_DRIVER (see
 * StorageService).
 */
@Controller()
export class UploadController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @Req() req: any,
    @Query('visibility') visibility: string | undefined,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 }), // 5MB limit
          new FileTypeValidator({ fileType: '.(png|jpeg|jpg|webp|pdf)' }),
        ],
        fileIsRequired: true,
      }),
    )
    file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const tenantId: string | undefined = req.user?.tenantId;
    if (!tenantId || !SAFE_SEGMENT.test(tenantId)) {
      throw new BadRequestException('Uploads require a workspace');
    }

    const ext = EXT_BY_MIME[file.mimetype];
    if (!ext) throw new BadRequestException('Unsupported file type');

    const isPublic = visibility === 'public';
    if (isPublic && ext === '.pdf') {
      throw new BadRequestException('Public uploads must be images');
    }
    const bucket = isPublic ? 'public' : 'proofs';
    const fileId = randomUUID();
    const fileName = `${fileId}${ext}`;
    const key = `${bucket}/${tenantId}/${fileName}`;
    await this.storage.put(key, file.buffer, file.mimetype);

    return {
      success: true,
      fileId,
      fileName,
      // Public images may live on a CDN/bucket URL; private files are always
      // served through this API so the login check applies.
      url: (isPublic && this.storage.publicUrl(key)) || `/uploads/${key}`,
      message: 'File securely uploaded and stored.',
    };
  }

  /**
   * Public catalog image. Served from disk by the static handler when the
   * file is local; this route covers files stored in S3/R2.
   */
  @Get('uploads/public/:tenantId/:file')
  async getPublicFile(
    @Param('tenantId') tenantId: string,
    @Param('file') file: string,
    @Res() res: Response,
  ) {
    if (!SAFE_SEGMENT.test(tenantId) || !SAFE_FILE.test(file)) {
      throw new NotFoundException();
    }
    return this.storage.send(
      res,
      `public/${tenantId}/${file}`,
      'public, max-age=86400',
    );
  }

  /** Private proof, tenant-scoped (new layout). */
  @Get('uploads/proofs/:tenantId/:file')
  @UseGuards(JwtAuthGuard)
  async getProof(
    @Req() req: any,
    @Param('tenantId') tenantId: string,
    @Param('file') file: string,
    @Res() res: Response,
  ) {
    if (!SAFE_SEGMENT.test(tenantId) || !SAFE_FILE.test(file)) {
      throw new NotFoundException();
    }
    const isOwner = req.user?.tenantId === tenantId;
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    if (!isOwner && !isSuperAdmin) throw new NotFoundException();
    return this.sendPrivate(res, `proofs/${tenantId}/${file}`);
  }

  /**
   * Legacy flat layout (uploads/proofs/<file>), used before files were
   * split by tenant and visibility. Catalog images that customers see are
   * still served publicly; anything else needs staff of the owning tenant.
   */
  @Get('uploads/proofs/:file')
  @UseGuards(OptionalJwtAuthGuard)
  async getLegacyProof(
    @Req() req: any,
    @Param('file') file: string,
    @Res() res: Response,
  ) {
    if (!SAFE_FILE.test(file)) throw new NotFoundException();
    const legacyUrl = `/uploads/proofs/${file}`;
    const key = `proofs/${file}`;

    const catalogUse = await this.prisma.serviceCatalogItem.findFirst({
      where: { imageUrl: { endsWith: legacyUrl } },
      select: { id: true },
    });
    if (catalogUse) return this.sendPrivate(res, key);

    const user = req.user;
    if (!user) throw new NotFoundException();
    if (user.role === 'SUPER_ADMIN') return this.sendPrivate(res, key);

    const payment = await this.prisma.bookingPayment.findFirst({
      where: { proofUrl: { endsWith: legacyUrl } },
      select: { tenantId: true },
    });
    // Files we cannot attribute to a tenant are only shown to staff whose
    // tenant references them; unattributed files stay hidden.
    if (!payment || payment.tenantId !== user.tenantId) {
      throw new NotFoundException();
    }
    return this.sendPrivate(res, key);
  }

  private sendPrivate(res: Response, key: string) {
    return this.storage.send(res, key, 'private, no-store');
  }
}
