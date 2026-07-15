import { ConfigService } from '@nestjs/config';
import { Provider } from '@nestjs/common';
import Consul = require('consul');

export const CONSUL_CLIENT = 'CONSUL_CLIENT';

export const consulClientProvider: Provider = {
  provide: CONSUL_CLIENT,
  useFactory: (config: ConfigService) =>
    new Consul({
      host: config.get<string>('CONSUL_HOST', 'localhost'),
      port: config.get<string>('CONSUL_PORT', '8500'),
      promisify: true,
    }),
  inject: [ConfigService],
};
