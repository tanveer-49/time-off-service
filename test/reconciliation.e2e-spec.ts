import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TimeOffModule } from '../src/time-off.module';
import { BalanceEntity } from '../src/domain/balance.entity';
import { ReconciliationService } from '../src/sync/reconciliation.service';

describe('Reconciliation Service Integration (e2e)', () => {
  let app: INestApplication;
  let balanceRepository: Repository<BalanceEntity>;
  let reconciliationService: ReconciliationService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [BalanceEntity],
          synchronize: true,
          dropSchema: true,
        }),
        TimeOffModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    balanceRepository = moduleFixture.get<Repository<BalanceEntity>>(getRepositoryToken(BalanceEntity));
    reconciliationService = moduleFixture.get<ReconciliationService>(ReconciliationService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await balanceRepository.clear();
  });

  it('updates existing balances and creates missing records via service', async () => {
    await balanceRepository.save({ employeeId: 10, locationId: 1, balanceDays: 5 });

    const result = await reconciliationService.reconcileBatch([
      { employeeId: 10, locationId: 1, balance: 12 },
      { employeeId: 10, locationId: 2, balance: 8 },
    ]);

    expect(result.reconciled).toBe(2);
    expect(result.details).toEqual([
      { employeeId: 10, locationId: 1, balance: 12 },
      { employeeId: 10, locationId: 2, balance: 8 },
    ]);

    const updatedOne = await balanceRepository.findOne({ where: { employeeId: 10, locationId: 1 } });
    const createdTwo = await balanceRepository.findOne({ where: { employeeId: 10, locationId: 2 } });

    expect(updatedOne?.balanceDays).toBe(12);
    expect(createdTwo?.balanceDays).toBe(8);
  });

  it('allows endpoint reconciliation through /sync/reconcile', async () => {
    await balanceRepository.save({ employeeId: 11, locationId: 1, balanceDays: 7 });

    const response = await request(app.getHttpServer())
      .post('/sync/reconcile')
      .send({ corpus: [{ employeeId: 11, locationId: 1, balance: 20 }] })
      .expect(201);

    expect(response.body).toEqual({ reconciled: 1, details: [{ employeeId: 11, locationId: 1, balance: 20 }] });

    const updated = await balanceRepository.findOne({ where: { employeeId: 11, locationId: 1 } });
    expect(updated?.balanceDays).toBe(20);
  });
});
