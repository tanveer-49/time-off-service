import { HcmClientService } from './hcm-client.service';

describe('HcmClientService', () => {
  let service: HcmClientService;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.HCM_SERVICE_URL = 'http://localhost:4000/hcm';
    service = new HcmClientService();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.resetAllMocks();
  });

  it('fetches balance from HCM and returns numeric balance', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ employeeId: 1, locationId: 1, balance: 15 }),
    });

    const balance = await service.getBalance(1, 1);

    expect(balance).toBe(15);
    expect(global.fetch).toHaveBeenCalledWith('http://localhost:4000/hcm/balance?employeeId=1&locationId=1');
  });

  it('submits a time-off request and returns HCM response', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ approved: true, balance: 8, message: 'Approved' }),
    });

    const response = await service.requestTimeOff({
      employeeId: 1,
      locationId: 1,
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      requestedDays: 2,
    });

    expect(response.approved).toBe(true);
    expect(response.balance).toBe(8);
    expect(global.fetch).toHaveBeenCalledWith('http://localhost:4000/hcm/time-off', expect.objectContaining({
      method: 'POST',
    }));
  });

  it('forwards forceError query to the HCM endpoint when requested', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ approved: false, balance: 10, message: 'Error path' }),
    });

    await service.requestTimeOff({
      employeeId: 2,
      locationId: 3,
      startDate: '2026-06-01',
      endDate: '2026-06-02',
      requestedDays: 2,
      forceError: true,
    });

    expect(global.fetch).toHaveBeenCalledWith('http://localhost:4000/hcm/time-off?forceError=true', expect.any(Object));
  });

  it('throws when the HCM response is not ok', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 500 });

    await expect(
      service.requestTimeOff({
        employeeId: 1,
        locationId: 1,
        startDate: '2026-05-01',
        endDate: '2026-05-02',
        requestedDays: 2,
      }),
    ).rejects.toThrow('HCM time-off request failed: 500');
  });
});
