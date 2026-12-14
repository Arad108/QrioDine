import { IsIn, IsOptional } from 'class-validator';
import { QR_IMAGE_FORMATS, QrImageFormat } from '../qr-codes.types';

export class QrDownloadDto {
  @IsOptional()
  @IsIn(QR_IMAGE_FORMATS)
  format: QrImageFormat = 'png';
}
