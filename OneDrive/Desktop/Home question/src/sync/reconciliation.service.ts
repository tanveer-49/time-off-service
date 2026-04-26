import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BalanceEntity } from '../domain/balance.entity';

export interface HcmBalanceCorpus {
  employeeId: number;
  locationId: number;
  balance: number;
}

@Injectable()
export class ReconciliationService {
  constructor(
    @InjectRepository(BalanceEntity)
    private readonly balanceRepository: Repository<BalanceEntity>,
  ) {}

  async reconcileBatch(corpus: HcmBalanceCorpus[]) {
    const results: any[] = [];

    for (const item of corpus) {
      const existing = await this.balanceRepository.findOne({
        where: { employeeId: item.employeeId, locationId: item.locationId },
      });

      if (existing) {
        existing.balanceDays = item.balance;
        await this.balanceRepository.save(existing);
      } else {
        const balance = this.balanceRepository.create({
          employeeId: item.employeeId,
          locationId: item.locationId,
          balanceDays: item.balance,
        });
        await this.balanceRepository.save(balance);
      }

      results.push({
        employeeId: item.employeeId,
        locationId: item.locationId,
        balance: item.balance,
      });
    }

    return {
      reconciled: results.length,
      details: results,
    };
  }
}
