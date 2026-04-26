import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimeOffService } from './time-off.service';
import { BalanceEntity } from '../domain/balance.entity';
import { TimeOffEntity, TimeOffStatus } from '../domain/time-off.entity';
import { HcmClientService } from '../infrastructure/hcm-client.service';

type MockRepository<T = any> = Partial<Record<keyof Repository<T>, jest.Mock>>;

const createMockRepository = <T = any>(): MockRepository<T> => ({
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn((dto) => dto),
});

describe('TimeOffService', () => {
  let service: TimeOffService;
  let balanceRepository: MockRepository<BalanceEntity>;
  let timeOffRepository: MockRepository<TimeOffEntity>;
  let hcmClient: { getBalance: jest.Mock; requestTimeOff: jest.Mock };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TimeOffService,
        { provide: getRepositoryToken(TimeOffEntity), useValue: createMockRepository() },
        { provide: getRepositoryToken(BalanceEntity), useValue: createMockRepository() },
        {
          provide: HcmClientService,
          useValue: {
            getBalance: jest.fn(),
            requestTimeOff: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<TimeOffService>(TimeOffService);
    balanceRepository = module.get<MockRepository<BalanceEntity>>(getRepositoryToken(BalanceEntity));
    timeOffRepository = module.get<MockRepository<TimeOffEntity>>(getRepositoryToken(TimeOffEntity));
    hcmClient = module.get(HcmClientService);
  });

  it('deducts balance and saves the time-off request when HCM approves', async () => {
    balanceRepository.findOne.mockResolvedValue({ employeeId: 1, locationId: 1, balanceDays: 10 });
    hcmClient.requestTimeOff.mockResolvedValue({ approved: true, balance: 8, message: 'OK' });
    timeOffRepository.create.mockImplementation((dto) => ({ id: 1, ...dto, status: TimeOffStatus.APPROVED }));
    timeOffRepository.save.mockResolvedValue({ id: 1, employeeId: 1, locationId: 1, startDate: '2026-05-01', endDate: '2026-05-02', status: TimeOffStatus.APPROVED, reason: 'Vacation' });
    balanceRepository.save.mockResolvedValue({ employeeId: 1, locationId: 1, balanceDays: 8 });

    const result = await service.requestTimeOff({
      employeeId: 1,
      locationId: 1,
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      reason: 'Vacation',
    });

    expect(result).toMatchObject({ employeeId: 1, locationId: 1, status: TimeOffStatus.APPROVED });
    expect(balanceRepository.save).toHaveBeenCalledWith({ employeeId: 1, locationId: 1, balanceDays: 8 });
    expect(hcmClient.requestTimeOff).toHaveBeenCalledWith({
      employeeId: 1,
      locationId: 1,
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      requestedDays: 2,
      forceError: undefined,
    });
  });

  it('rejects a request when the local cached balance is insufficient', async () => {
    balanceRepository.findOne.mockResolvedValue({ employeeId: 1, locationId: 1, balanceDays: 1 });

    await expect(
      service.requestTimeOff({
        employeeId: 1,
        locationId: 1,
        startDate: '2026-05-01',
        endDate: '2026-05-02',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(hcmClient.getBalance).not.toHaveBeenCalled();
    expect(hcmClient.requestTimeOff).not.toHaveBeenCalled();
  });

  it('checks HCM source-of-truth when no local balance exists', async () => {
    balanceRepository.findOne.mockResolvedValue(null);
    hcmClient.getBalance.mockResolvedValue(5);
    hcmClient.requestTimeOff.mockResolvedValue({ approved: true, balance: 3, message: 'OK' });
    timeOffRepository.create.mockImplementation((dto) => ({ id: 2, ...dto, status: TimeOffStatus.APPROVED }));
    timeOffRepository.save.mockResolvedValue({ id: 2, employeeId: 2, locationId: 2, startDate: '2026-06-01', endDate: '2026-06-02', status: TimeOffStatus.APPROVED });
    balanceRepository.save.mockResolvedValue({ employeeId: 2, locationId: 2, balanceDays: 3 });

    const result = await service.requestTimeOff({
      employeeId: 2,
      locationId: 2,
      startDate: '2026-06-01',
      endDate: '2026-06-02',
    });

    expect(result).toMatchObject({ employeeId: 2, locationId: 2, status: TimeOffStatus.APPROVED });
    expect(hcmClient.getBalance).toHaveBeenCalledWith(2, 2);
    expect(balanceRepository.save).toHaveBeenCalledWith({ employeeId: 2, locationId: 2, balanceDays: 3 });
  });

  it('throws when HCM request fails and does not persist a new request', async () => {
    balanceRepository.findOne.mockResolvedValue(null);
    hcmClient.getBalance.mockResolvedValue(10);
    hcmClient.requestTimeOff.mockRejectedValue(new Error('HCM service unavailable'));

    await expect(
      service.requestTimeOff({
        employeeId: 1,
        locationId: 1,
        startDate: '2026-06-01',
        endDate: '2026-06-02',
      }),
    ).rejects.toThrow('HCM service unavailable');

    expect(balanceRepository.save).not.toHaveBeenCalled();
    expect(timeOffRepository.save).not.toHaveBeenCalled();
  });

  it('rejects invalid date ranges for a time-off request', async () => {
    await expect(
      service.requestTimeOff({
        employeeId: 1,
        locationId: 1,
        startDate: 'invalid-date',
        endDate: '2026-06-02',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.requestTimeOff({
        employeeId: 1,
        locationId: 1,
        startDate: '2026-06-05',
        endDate: '2026-06-02',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates local cache when HCM balance differs during checkBalance', async () => {
    balanceRepository.findOne.mockResolvedValue({ employeeId: 5, locationId: 1, balanceDays: 3 });
    hcmClient.getBalance.mockResolvedValue(7);
    balanceRepository.save.mockResolvedValue({ employeeId: 5, locationId: 1, balanceDays: 7 });

    const result = await service.checkBalance(5, 1);

    expect(result).toEqual({
      employeeId: 5,
      locationId: 1,
      sourceOfTruth: 'HCM',
      hcmBalance: 7,
      localBalance: 7,
      synced: false,
    });
    expect(balanceRepository.save).toHaveBeenCalledWith({ employeeId: 5, locationId: 1, balanceDays: 7 });
  });
});
