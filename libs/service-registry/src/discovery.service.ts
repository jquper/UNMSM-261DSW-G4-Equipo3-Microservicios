import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { CONSUL_CLIENT } from './consul-client.provider';

/**
 * Equivalente al balanceo de Feign+Eureka (`lb://<service>`): resuelve el
 * nombre lógico de un servicio a la URL base de una instancia sana,
 * repartiendo la carga con round-robin entre las instancias registradas.
 */
@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);
  private readonly roundRobinCounters = new Map<string, number>();

  constructor(@Inject(CONSUL_CLIENT) private readonly consul: any) {}

  async resolve(serviceName: string): Promise<string> {
    const instances = await this.consul.health.service({ service: serviceName, passing: true });

    if (!instances || instances.length === 0) {
      throw new ServiceUnavailableException(
        `No hay instancias sanas de "${serviceName}" registradas en Consul`,
      );
    }

    const current = this.roundRobinCounters.get(serviceName) ?? 0;
    const index = current % instances.length;
    this.roundRobinCounters.set(serviceName, current + 1);

    const entry = instances[index];
    const address = entry.Service.Address || entry.Node.Address;
    const port = entry.Service.Port;
    const baseUrl = `http://${address}:${port}`;

    this.logger.debug(`"${serviceName}" -> ${baseUrl} (instancia ${index + 1}/${instances.length})`);
    return baseUrl;
  }
}
