import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { MAX_IMAGE_BYTES } from './media.service';

/** Lets the API accept a photo as a raw request body, with no multipart dependency. */
export function registerImageParser(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(
      /^image\/(jpeg|png|webp)$/,
      { parseAs: 'buffer', bodyLimit: MAX_IMAGE_BYTES },
      (_request, body, done) => done(null, body),
    );
}
