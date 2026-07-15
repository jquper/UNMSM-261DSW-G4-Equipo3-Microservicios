import { Logger } from '@nestjs/common';
import Consul = require('consul');

const logger = new Logger('ConsulConfigLoader');

function buildClient(): any {
  return new Consul({
    host: process.env.CONSUL_HOST || 'localhost',
    port: process.env.CONSUL_PORT || '8500',
    promisify: true,
  });
}

/**
 * Equivalente a `spring.config.import: optional:configserver:...`: carga
 * pares clave/valor desde Consul KV bajo `config/shared/*` y
 * `config/<serviceName>/*` y los vuelca en `process.env` ANTES de que Nest
 * arranque, para que `ConfigService` los vea como si fueran variables de
 * entorno normales. Si Consul no está disponible (dev sin Docker), no falla:
 * sigue con lo que ya haya en `.env`/entorno, igual que el `optional:` de Spring.
 */
export async function loadConsulConfig(serviceName: string): Promise<void> {
  const consul = buildClient();

  for (const prefix of ['config/shared/', `config/${serviceName}/`]) {
    try {
      const pairs = await consul.kv.get({ key: prefix, recurse: true });
      if (!pairs) continue;

      for (const pair of pairs) {
        const key = pair.Key.slice(prefix.length);
        if (!key || pair.Value == null) continue;
        // No pisar variables ya definidas explícitamente en el entorno/.env
        if (process.env[key] === undefined) {
          process.env[key] = pair.Value;
        }
      }
      logger.log(`Config cargada desde Consul KV: ${prefix}`);
    } catch (err) {
      logger.warn(
        `No se pudo leer "${prefix}" desde Consul (${(err as Error).message}). Usando variables de entorno locales.`,
      );
    }
  }
}
