import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ServiceRegistryModule } from '@clinica-ms/service-registry';
import { DatabaseModule } from '@clinica-ms/database';
import { HealthModule, GatewaySecretGuard, RolesGuard } from '@clinica-ms/common';
import * as schema from './database/schema';
import { MedicalRecordsModule } from './medical-records/medical-records.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ServiceRegistryModule.forRoot(),
    DatabaseModule.forRoot(schema),
    HealthModule,
    MedicalRecordsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: GatewaySecretGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
