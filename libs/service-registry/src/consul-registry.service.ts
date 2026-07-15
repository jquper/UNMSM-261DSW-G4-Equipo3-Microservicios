import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CONSUL_CLIENT } from './consul-client.provider';

/**
 * Equivalente al cliente Eureka del demo Java: registra esta instancia en el
 * catálogo de Consul al arrancar y la da de baja al apagar (graceful shutdown).
 */
@Injectable()
export class ConsulRegistryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ConsulRegistryService.name);
  private serviceId: string | null = null;

  constructor(
    @Inject(CONSUL_CLIENT) private readonly consul: any,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    const serviceName = this.config.getOrThrow<string>('SERVICE_NAME');
    const port = Number(this.config.getOrThrow<string>('PORT'));
    const host = this.config.get<string>('SERVICE_HOST', serviceName);
    this.serviceId = `${serviceName}-${host}-${port}`;

    await this.consul.agent.service.register({
      id: this.serviceId,
      name: serviceName,
      address: host,
      port,
      tags: ['nestjs', 'clinica-ms'],
      check: {
        http: `http://${host}:${port}/health`,
        interval: '10s',
        timeout: '5s',
        deregistercriticalserviceafter: '1m',
      },
    });

    this.logger.log(`Registrado en Consul como "${this.serviceId}" (${host}:${port})`);
  }

  async onApplicationShutdown() {
    if (!this.serviceId) return;
    await this.consul.agent.service.deregister(this.serviceId);
    this.logger.log(`Baja de Consul: "${this.serviceId}"`);
  }
}
