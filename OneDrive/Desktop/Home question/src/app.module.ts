import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TimeOffModule } from './time-off.module';
import { BalanceEntity } from './domain/balance.entity';
import { TimeOffEntity } from './domain/time-off.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: process.env.SQLITE_DB_PATH ?? 'data/time-off.db',
      entities: [TimeOffEntity, BalanceEntity],
      synchronize: true,
    }),
    TimeOffModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
