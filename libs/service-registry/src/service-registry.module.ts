import { DynamicModule, Module, Provider } from '@nestjs/common';
import { CONSUL_CLIENT, consulClientProvider } from './consul-client.provider';
import { ConsulRegistryService } from './consul-registry.service';
import { DiscoveryService } from './discovery.service';

export interface ServiceRegistryOptions {
  /** false para apps que no deben auto-registrarse en Consul (p.ej. el Gateway). Default: true. */
  register?: boolean;
}

@Module({})
export class ServiceRegistryModule {
  static forRoot(options: ServiceRegistryOptions = {}): DynamicModule {
    const providers: Provider[] = [consulClientProvider, DiscoveryService];

    if (options.register !== false) {
      providers.push(ConsulRegistryService);
    }

    return {
      module: ServiceRegistryModule,
      global: true,
      providers,
      exports: [CONSUL_CLIENT, DiscoveryService],
    };
  }
}
