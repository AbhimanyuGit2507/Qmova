import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { FinderService } from './finder.service';
import { FinderController, SeatingController } from './seating.controller';
import { SeatingService } from './seating.service';

/** Who sits where at an event, and the page where guests find their table. */
@Module({
  imports: [PrismaModule],
  controllers: [FinderController, SeatingController],
  providers: [FinderService, SeatingService],
  exports: [SeatingService],
})
export class SeatingModule {}
