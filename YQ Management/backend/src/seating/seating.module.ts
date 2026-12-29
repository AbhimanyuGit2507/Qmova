import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { FinderService } from './finder.service';
import { HostLinkGuard } from './host-link.guard';
import { HostController } from './host.controller';
import { SeatingCron } from './seating.cron';
import { FinderController, SeatingController } from './seating.controller';
import { SeatingService } from './seating.service';

/** Who sits where at an event, and the page where guests find their table. */
@Module({
  imports: [PrismaModule],
  controllers: [FinderController, HostController, SeatingController],
  providers: [FinderService, HostLinkGuard, SeatingCron, SeatingService],
  exports: [SeatingService],
})
export class SeatingModule {}
