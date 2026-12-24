import { Module } from '@nestjs/common';
import { BlockOffService } from './block-off.service';
import { BlockOffController } from './block-off.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [BlockOffController],
  providers: [BlockOffService],
})
export class BlockOffModule {}
