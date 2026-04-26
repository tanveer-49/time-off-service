import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HcmClientService } from '../infrastructure/hcm-client.service';
import { BalanceEntity } from '../domain/balance.entity';
import { TimeOffEntity, TimeOffStatus } from '../domain/time-off.entity';

interface RequestTimeOffPayload {
  employeeId: number;
  locationId: number;
  startDate: string;
  endDate: string;
  reason?: string;
  forceHcmFailure?: boolean;
}

@Injectable()
export class TimeOffService {
  constructor(
    @InjectRepository(TimeOffEntity)
    private readonly timeOffRepository: Repository<TimeOffEntity>,
    @InjectRepository(BalanceEntity)
    private readonly balanceRepository: Repository<BalanceEntity>,
    private readonly hcmClient: HcmClientService,
  ) {}

  private calculateRequestedDays(startDate: string, endDate: string): number {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('startDate and endDate must be valid ISO dates');
    }

    const diffMs = end.getTime() - start.getTime();
    if (diffMs < 0) {
      throw new BadRequestException('endDate must be on or after startDate');
    }

    return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
  }

  private async getLocalBalance(employeeId: number, locationId: number): Promise<number> {
    const record = await this.balanceRepository.findOne({ where: { employeeId, locationId } });
    return record?.balanceDays ?? 0;
  }

  private async upsertLocalBalance(employeeId: number, locationId: number, balanceDays: number) {
    const existing = await this.balanceRepository.findOne({ where: { employeeId, locationId } });
    if (existing) {
      existing.balanceDays = balanceDays;
      return this.balanceRepository.save(existing);
    }

    const balance = this.balanceRepository.create({ employeeId, locationId, balanceDays });
    return this.balanceRepository.save(balance);
  }

  async requestTimeOff(payload: RequestTimeOffPayload) {
    const requestedDays = this.calculateRequestedDays(payload.startDate, payload.endDate);
    const localRecord = await this.balanceRepository.findOne({
      where: { employeeId: payload.employeeId, locationId: payload.locationId },
    });
    const localBalance = localRecord?.balanceDays ?? null;

    if (localBalance !== null && localBalance < requestedDays) {
      throw new BadRequestException('Insufficient leave balance in local cache.');
    }

    if (localBalance === null) {
      const hcmBalance = await this.hcmClient.getBalance(payload.employeeId, payload.locationId);
      if (hcmBalance < requestedDays) {
        throw new BadRequestException('Insufficient leave balance according to HCM source of truth.');
      }
    }

    const hcmResult = await this.hcmClient.requestTimeOff({
      employeeId: payload.employeeId,
      locationId: payload.locationId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      requestedDays,
      forceError: payload.forceHcmFailure,
    });

    if (!hcmResult.approved) {
      await this.upsertLocalBalance(payload.employeeId, payload.locationId, hcmResult.balance);
      throw new BadRequestException(hcmResult.message ?? 'HCM declined the time off request.');
    }

    await this.upsertLocalBalance(payload.employeeId, payload.locationId, hcmResult.balance);

    const request = this.timeOffRepository.create({
      employeeId: payload.employeeId,
      locationId: payload.locationId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      status: TimeOffStatus.APPROVED,
      reason: payload.reason,
    });

    return this.timeOffRepository.save(request);
  }

  async checkBalance(employeeId: number, locationId: number) {
    const localBalance = await this.getLocalBalance(employeeId, locationId);
    const hcmBalance = await this.hcmClient.getBalance(employeeId, locationId);
    const difference = hcmBalance - localBalance;

    if (difference !== 0) {
      await this.upsertLocalBalance(employeeId, locationId, hcmBalance);
    }

    return {
      employeeId,
      locationId,
      sourceOfTruth: 'HCM',
      hcmBalance,
      localBalance: hcmBalance,
      synced: difference === 0,
    };
  }
}
