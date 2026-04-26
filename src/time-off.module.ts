import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BalanceEntity } from './domain/balance.entity';
import { TimeOffEntity } from './domain/time-off.entity';
import { HcmClientService } from './infrastructure/hcm-client.service';
import { HcmMockController } from './infrastructure/hcm-mock.controller';
import { TimeOffController } from './api/time-off.controller';
import { TimeOffService } from './api/time-off.service';
import { ReconciliationService } from './sync/reconciliation.service';
import { SyncController } from './api/sync.controller';

@Module({
  imports: [TypeOrmModule.forFeature([TimeOffEntity, BalanceEntity])],
  controllers: [TimeOffController, HcmMockController, SyncController],
  providers: [TimeOffService, HcmClientService, ReconciliationService],
  exports: [TimeOffService, ReconciliationService],
})
export class TimeOffModule {}
