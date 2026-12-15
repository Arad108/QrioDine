import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import { CurrentTenant } from '../../common/decorators/current-tenant.decorator';
import { OwnerAccess } from '../../common/decorators/restaurant-access.decorator';
import { MediaService } from './media.service';

interface FileReply {
  header(name: string, value: string): FileReply;
  send(body: Buffer): unknown;
}

@Controller()
export class MediaController {
  constructor(private readonly media: MediaService) {}

  /** The request body is the image file itself (see registerImageParser). */
  @Post('restaurants/me/media')
  @OwnerAccess()
  upload(@CurrentTenant() restaurantId: string, @Body() body: unknown) {
    return this.media.store(restaurantId, body);
  }

  /** Photos never change once stored, so browsers and CDNs may keep them. */
  @Get('public/media/:id')
  async read(@Param('id', ParseUUIDPipe) id: string, @Res() reply: FileReply): Promise<void> {
    const { contentType, data } = await this.media.read(id);
    reply
      .header('Content-Type', contentType)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .send(data);
  }
}
