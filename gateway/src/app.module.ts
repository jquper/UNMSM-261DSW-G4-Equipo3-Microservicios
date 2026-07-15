import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ServiceRegistryModule } from '@clinica-ms/service-registry';
import { RedisModule, HealthModule } from '@clinica-ms/common';
import { AuthModule } from './auth/auth.module';
import { ProxyModule } from './proxy/proxy.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // El Gateway consulta a Consul (discovery) pero no se registra a sí mismo:
    // nada lo descubre, los clientes le pegan directo a su puerto expuesto.
    ServiceRegistryModule.forRoot({ register: false }),
    RedisModule,
    // TODO: backend por Redis antes de correr varias réplicas del Gateway;
    // en memoria es suficiente para una sola instancia (fase 0).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    HealthModule,
    AuthModule,
    ProxyModule,
  ],
})
export class AppModule {}
