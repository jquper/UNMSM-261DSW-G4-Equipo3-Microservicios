import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { CONSUL_CLIENT } from '@clinica-ms/service-registry';

export interface RouteEntry {
  pathPrefix: string;
  serviceName: string;
  /** Rutas públicas (login, health) que no requieren JWT — p.ej. /api/identity/auth */
  public?: boolean;
}

const ROUTE_TABLE_KEY = 'config/gateway/ROUTES';
const REFRESH_INTERVAL_MS = 30_000;

/**
 * Equivalente a las rutas declarativas de Spring Cloud Gateway
 * (`261DSWSpringMSDemo01Gateway.yaml`), pero leídas dinámicamente desde
 * Consul KV en vez de un yaml estático, para poder agregar servicios sin
 * reconstruir el Gateway.
 */
@Injectable()
export class RouteTableService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RouteTableService.name);
  private routes: RouteEntry[] = [];
  private refreshHandle?: NodeJS.Timeout;

  constructor(@Inject(CONSUL_CLIENT) private readonly consul: any) {}

  async onApplicationBootstrap() {
    await this.refresh();
    this.refreshHandle = setInterval(() => void this.refresh(), REFRESH_INTERVAL_MS);
  }

  onApplicationShutdown() {
    if (this.refreshHandle) clearInterval(this.refreshHandle);
  }

  private async refresh() {
    try {
      const raw = await this.consul.kv.get(ROUTE_TABLE_KEY);
      if (!raw?.Value) return;
      this.routes = JSON.parse(raw.Value);
      this.logger.log(`Tabla de rutas actualizada (${this.routes.length} rutas)`);
    } catch (err) {
      this.logger.warn(`No se pudo refrescar la tabla de rutas desde Consul: ${(err as Error).message}`);
    }
  }

  /** Longest-prefix match, igual que el matching de `Path=/servicio/**` en Spring Cloud Gateway. */
  match(path: string): RouteEntry | undefined {
    return [...this.routes]
      .sort((a, b) => b.pathPrefix.length - a.pathPrefix.length)
      .find((route) => path === route.pathPrefix || path.startsWith(`${route.pathPrefix}/`));
  }
}
