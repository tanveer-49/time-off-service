import { Injectable } from '@nestjs/common';

export interface HcmBalanceResponse {
  employeeId: number;
  locationId: number;
  balance: number;
}

export interface HcmTimeOffRequest {
  employeeId: number;
  locationId: number;
  startDate: string;
  endDate: string;
  requestedDays: number;
  forceError?: boolean;
}

export interface HcmTimeOffResponse {
  approved: boolean;
  balance: number;
  message?: string;
}

@Injectable()
export class HcmClientService {
  private readonly serviceUrl = process.env.HCM_SERVICE_URL ?? 'http://localhost:3000/hcm';

  async getBalance(employeeId: number, locationId: number): Promise<number> {
    const url = new URL(`${this.serviceUrl}/balance`);
    url.searchParams.set('employeeId', String(employeeId));
    url.searchParams.set('locationId', String(locationId));

    const response = await fetch(url.toString());
    if (!response.ok) {
      throw new Error(`HCM balance lookup failed: ${response.status}`);
    }

    const payload = (await response.json()) as HcmBalanceResponse;
    return payload.balance;
  }

  async requestTimeOff(request: HcmTimeOffRequest): Promise<HcmTimeOffResponse> {
    const url = new URL(`${this.serviceUrl}/time-off`);
    if (request.forceError) {
      url.searchParams.set('forceError', 'true');
    }

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`HCM time-off request failed: ${response.status}`);
    }

    return (await response.json()) as HcmTimeOffResponse;
  }
}
