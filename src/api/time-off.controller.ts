import { Body, Controller, Get, HttpException, HttpStatus, Post, Query } from '@nestjs/common';
import { TimeOffService } from './time-off.service';

class RequestTimeOffDto {
  employeeId: number;
  locationId: number;
  startDate: string;
  endDate: string;
  reason?: string;
  forceHcmFailure?: boolean;
}

@Controller('time-off')
export class TimeOffController {
  constructor(private readonly timeOffService: TimeOffService) {}

  @Post('request')
  async requestTimeOff(@Body() payload: RequestTimeOffDto) {
    try {
      return await this.timeOffService.requestTimeOff(payload);
    } catch (error) {
      throw new HttpException(
        (error as Error).message || 'Unable to process time-off request',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('balance')
  async getBalance(
    @Query('employeeId') employeeId: string,
    @Query('locationId') locationId: string,
  ) {
    if (!employeeId || !locationId) {
      throw new HttpException('employeeId and locationId are required', HttpStatus.BAD_REQUEST);
    }

    return this.timeOffService.checkBalance(Number(employeeId), Number(locationId));
  }
}
