import { Body, Controller, Post } from '@nestjs/common';
import { ReconciliationService, HcmBalanceCorpus } from '../sync/reconciliation.service';

@Controller('sync')
export class SyncController {
  constructor(private readonly reconciliationService: ReconciliationService) {}

  @Post('reconcile')
  async reconcile(@Body('corpus') corpus: HcmBalanceCorpus[]) {
    return this.reconciliationService.reconcileBatch(corpus);
  }
}
