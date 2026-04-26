import { HcmMockController } from './hcm-mock.controller';

describe('HcmMockController', () => {
  let controller: HcmMockController;

  beforeEach(() => {
    controller = new HcmMockController();
  });

  it('returns a default balance when no explicit balance exists', () => {
    const response = controller.getBalance('1', '1');
    expect(response.balance).toBe(20);
    expect(response.employeeId).toBe(1);
    expect(response.locationId).toBe(1);
  });

  it('approves a time-off request when enough balance exists', () => {
    const response = controller.requestTimeOff(undefined as any, {
      employeeId: 1,
      locationId: 1,
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      requestedDays: 5,
    });

    expect(response.approved).toBe(true);
    expect(response.balance).toBe(15);
  });

  it('rejects a request if requested days exceed the available mock balance', () => {
    const response = controller.requestTimeOff(undefined as any, {
      employeeId: 2,
      locationId: 2,
      startDate: '2026-05-01',
      endDate: '2026-05-20',
      requestedDays: 25,
    });

    expect(response.approved).toBe(false);
    expect(response.message).toContain('insufficient balance');
  });

  it('throws an error when forceError is enabled', () => {
    expect(() =>
      controller.requestTimeOff('true' as any, {
        employeeId: 1,
        locationId: 1,
        startDate: '2026-05-01',
        endDate: '2026-05-02',
        requestedDays: 2,
      }),
    ).toThrow('Simulated HCM failure');
  });

  it('resets mocked balances to the default after reset()', () => {
    controller.requestTimeOff(undefined as any, {
      employeeId: 1,
      locationId: 1,
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      requestedDays: 2,
    });
    controller.reset();
    const response = controller.getBalance('1', '1');
    expect(response.balance).toBe(20);
  });
});
