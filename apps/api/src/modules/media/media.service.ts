import { Injectable } from '@nestjs/common';
import { ErrorCode } from '../../common/constants/error-codes';
import { notFound, unprocessable } from '../../common/utils/errors.util';
import { BaseRepository } from '../../database/base.repository';
import { PrismaService } from '../../database/prisma.service';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Decided from the file's own bytes; the browser's claim is not trusted. */
export function detectImageType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/**
 * Photos live in PostgreSQL so a new deployment needs no storage account. Everything
 * else only sees the URL, so moving to object storage (ADR-006) means changing this class.
 */
@Injectable()
export class MediaService extends BaseRepository {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async store(restaurantId: string, data: unknown): Promise<{ url: string }> {
    if (!Buffer.isBuffer(data) || data.length === 0) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Send the photo as the request body');
    }
    const contentType = detectImageType(data);
    if (!contentType) {
      throw unprocessable(ErrorCode.VALIDATION_ERROR, 'Use a JPG, PNG or WebP photo');
    }
    const asset = (await this.scopedCreate('mediaAsset', restaurantId, {
      data: { contentType, data },
    })) as { id: string };
    return { url: `/api/v1/public/media/${asset.id}` };
  }

  async read(id: string): Promise<{ contentType: string; data: Buffer }> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw notFound('Photo');
    return { contentType: asset.contentType, data: Buffer.from(asset.data) };
  }
}
