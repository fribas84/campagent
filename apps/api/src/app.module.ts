import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { EventsModule } from './events/events.module';
import { ExpensesModule } from './expenses/expenses.module';
import { FilesModule } from './files/files.module';
import { HealthController } from './health.controller';
import { CoreModule } from './prisma/core.module';
import { RegistrationsModule } from './registrations/registrations.module';
import { SettlementModule } from './settlement/settlement.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    CoreModule,
    AuthModule,
    FilesModule,
    EventsModule,
    RegistrationsModule,
    ExpensesModule,
    SettlementModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
