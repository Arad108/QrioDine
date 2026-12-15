import { Module } from '@nestjs/common';
import { GuardsModule } from '../../common/guards/guards.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

@Module({
  imports: [GuardsModule],
  controllers: [MediaController],
  providers: [MediaService],
})
export class MediaModule {}
