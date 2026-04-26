import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimeOffModule } from '../src/time-off.module';
import { BalanceEntity } from '../src/domain/balance.entity';
import { TimeOffEntity } from '../src/domain/time-off.entity';
import { HcmMockController } from '../src/infrastructure/hcm-mock.controller';

describe('Time-Off Microservice (e2e)', () => {
  let app: INestApplication;
  let balanceRepository: Repository<BalanceEntity>;
  let timeOffRepository: Repository<TimeOffEntity>;
  let hcmMockController: HcmMockController;

  beforeAll(async () => {
    process.env.HCM_SERVICE_URL = 'http://127.0.0.1:34567/hcm';

    const moduleFixture = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [TimeOffEntity, BalanceEntity],
          synchronize: true,
          dropSchema: true,
        }),
        TimeOffModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    await app.listen(34567);

    balanceRepository = moduleFixture.get<Repository<BalanceEntity>>(getRepositoryToken(BalanceEntity));
    timeOffRepository = moduleFixture.get<Repository<TimeOffEntity>>(getRepositoryToken(TimeOffEntity));
    hcmMockController = app.get(HcmMockController, { strict: false });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await timeOffRepository.clear();
    await balanceRepository.clear();
    hcmMockController.reset();
  });

  it('Request Creation: POST /time-off/request decreases local SQLite balance', async () => {
    await request(app.getHttpServer())
      .post('/hcm/time-off')
      .send({
        employeeId: 1,
        locationId: 1,
        startDate: '2026-05-01',
        endDate: '2026-05-10',
        requestedDays: 10,
      })
      .expect(200);

    await balanceRepository.save({
      employeeId: 1,
      locationId: 1,
      balanceDays: 10,
    });

    await request(app.getHttpServer())
      .post('/time-off/request')
      .send({
        employeeId: 1,
        locationId: 1,
        startDate: '2026-05-11',
        endDate: '2026-05-12',
        reason: 'Vacation',
      })
      .expect(201);

    const localBalance = await balanceRepository.findOne({
      where: { employeeId: 1, locationId: 1 },
    });
    expect(localBalance?.balanceDays).toBe(8);
  });

  it('Over-limit Rejection: POST /time-off/request returns 400 for too many days', async () => {
    await balanceRepository.save({
      employeeId: 2,
      locationId: 1,
      balanceDays: 10,
    });

    const response = await request(app.getHttpServer())
      .post('/time-off/request')
      .send({
        employeeId: 2,
        locationId: 1,
        startDate: '2026-05-01',
        endDate: '2026-05-15',
        reason: 'Long vacation',
      })
      .expect(400);

    expect(response.body.message).toContain('Insufficient leave balance in local cache.');

    const localBalance = await balanceRepository.findOne({
      where: { employeeId: 2, locationId: 1 },
    });
    expect(localBalance?.balanceDays).toBe(10);
  });

  it('HCM Mock Integration: service calls mock HCM API and updates balances accordingly', async () => {
    const createResponse = await request(app.getHttpServer())
      .post('/time-off/request')
      .send({
        employeeId: 3,
        locationId: 2,
        startDate: '2026-05-01',
        endDate: '2026-05-02',
        reason: 'HCM test',
      })
      .expect(201);

    expect(createResponse.body.employeeId).toBe(3);
    expect(createResponse.body.locationId).toBe(2);

    const hcmResponse = await request(app.getHttpServer())
      .get('/hcm/balance')
      .query({ employeeId: 3, locationId: 2 })
      .expect(200);

    expect(hcmResponse.body.balance).toBe(18);

    const localBalance = await balanceRepository.findOne({
      where: { employeeId: 3, locationId: 2 },
    });
    expect(localBalance?.balanceDays).toBe(18);
  });

  it('Batch Sync Test: POST /sync/reconcile updates balances per employee and location', async () => {
    await balanceRepository.save([
      { employeeId: 4, locationId: 1, balanceDays: 5 },
      { employeeId: 4, locationId: 2, balanceDays: 7 },
    ]);

    const syncResponse = await request(app.getHttpServer())
      .post('/sync/reconcile')
      .send({
        corpus: [
          { employeeId: 4, locationId: 1, balance: 15 },
          { employeeId: 4, locationId: 2, balance: 10 },
        ],
      })
      .expect(201);

    expect(syncResponse.body.reconciled).toBe(2);
    expect(syncResponse.body.details).toEqual([
      { employeeId: 4, locationId: 1, balance: 15 },
      { employeeId: 4, locationId: 2, balance: 10 },
    ]);

    const updatedLocationOne = await balanceRepository.findOne({
      where: { employeeId: 4, locationId: 1 },
    });
    const updatedLocationTwo = await balanceRepository.findOne({
      where: { employeeId: 4, locationId: 2 },
    });

    expect(updatedLocationOne?.balanceDays).toBe(15);
    expect(updatedLocationTwo?.balanceDays).toBe(10);
  });
});
