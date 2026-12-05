import { Global, Module } from '@nestjs/common';
import { RealtimeBus } from './realtime.bus';

/**
 * Global so any producer can inject RealtimeBus without importing a feature
 * module. EventEmitterModule.forRoot() is registered once in AppModule.
 */
@Global()
@Module({
  providers: [RealtimeBus],
  exports: [RealtimeBus],
})
export class EventsModule {}
