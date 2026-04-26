import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, InternalServerErrorException, Post, Query } from '@nestjs/common';

interface HcmTimeOffPayload {
  employeeId: number;
  locationId: number;
  startDate: string;
  endDate: string;
  requestedDays: number;
}

@Controller('hcm')
export class HcmMockController {
  private balances: Record<string, number> = {};

  private getKey(employeeId: number, locationId: number): string {
    return `${employeeId}:${locationId}`;
  }

  private getDefaultBalance(): number {
    return 20;
  }

  @Get('balance')
  getBalance(@Query('employeeId') employeeId: string, @Query('locationId') locationId: string) {
    const id = Number(employeeId);
    const loc = Number(locationId);
    const key = this.getKey(id, loc);
    const balance = this.balances[key] ?? this.getDefaultBalance();

    return { employeeId: id, locationId: loc, balance };
  }

  @Post('time-off')
  @HttpCode(HttpStatus.OK)
  requestTimeOff(
    @Query('forceError') forceError: string,
    @Body() payload: HcmTimeOffPayload,
  ) {
    if (forceError === 'true') {
      throw new InternalServerErrorException('Simulated HCM failure');
    }

    const key = this.getKey(payload.employeeId, payload.locationId);
    const currentBalance = this.balances[key] ?? this.getDefaultBalance();

    if (payload.requestedDays > currentBalance) {
      return {
        approved: false,
        balance: currentBalance,
        message: 'HCM rejected the request due to insufficient balance.',
      };
    }

    this.balances[key] = currentBalance - payload.requestedDays;

    return {
      approved: true,
      balance: this.balances[key],
      message: 'HCM approved the request and reserved the balance.',
    };
  }

  reset() {
    this.balances = {};
  }
}
