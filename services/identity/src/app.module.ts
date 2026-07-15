import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ServiceRegistryModule } from '@clinica-ms/service-registry';
import { DatabaseModule } from '@clinica-ms/database';
import { HealthModule, GatewaySecretGuard, RolesGuard, RedisModule } from '@clinica-ms/common';
import * as schema from './database/schema';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ServiceRegistryModule.forRoot(),
    DatabaseModule.forRoot(schema),
    RedisModule,
    HealthModule,
    UsersModule,
    AuthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: GatewaySecretGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
