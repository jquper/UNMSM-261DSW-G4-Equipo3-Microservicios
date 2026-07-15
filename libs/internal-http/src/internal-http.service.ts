import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { DiscoveryService } from '@clinica-ms/service-registry';
import { GATEWAY_SECRET_HEADER } from '@clinica-ms/common';
import type { ApiResponse } from '@clinica-ms/common';

export interface InternalCallOptions {
  /** Headers de identidad a propagar (p.ej. X-User-Id/X-User-Role recibidos del Gateway). */
  headers?: Record<string, string>;
}

/**
 * Equivalente al cliente Feign (`@FeignClient(name="...")`) del demo Java:
 * resuelve el nombre lógico del servicio destino vía Consul (DiscoveryService)
 * y agrega el header de confianza que exige el `GatewaySecretGuard` de cada
 * servicio interno.
 */
@Injectable()
export class InternalHttpService {
  constructor(
    private readonly http: HttpService,
    private readonly discovery: DiscoveryService,
    private readonly config: ConfigService,
  ) {}

  get<T>(serviceName: string, path: string, opts?: InternalCallOptions): Promise<T> {
    return this.request<T>('GET', serviceName, path, undefined, opts);
  }

  post<T>(serviceName: string, path: string, body?: unknown, opts?: InternalCallOptions): Promise<T> {
    return this.request<T>('POST', serviceName, path, body, opts);
  }

  patch<T>(serviceName: string, path: string, body?: unknown, opts?: InternalCallOptions): Promise<T> {
    return this.request<T>('PATCH', serviceName, path, body, opts);
  }

  delete<T>(serviceName: string, path: string, opts?: InternalCallOptions): Promise<T> {
    return this.request<T>('DELETE', serviceName, path, undefined, opts);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    serviceName: string,
    path: string,
    data: unknown,
    opts?: InternalCallOptions,
  ): Promise<T> {
    const baseUrl = await this.discovery.resolve(serviceName);
    const secret = this.config.getOrThrow<string>('GATEWAY_SHARED_SECRET');

    const response = await firstValueFrom(
      this.http.request<ApiResponse<T>>({
        method,
        url: `${baseUrl}${path}`,
        data,
        headers: {
          [GATEWAY_SECRET_HEADER]: secret,
          ...opts?.headers,
        },
      }),
    );
    // Todo servicio envuelve sus respuestas con ResponseInterceptor
    // ({success, data, timestamp}) — se desenvuelve aquí, en un solo lugar,
    // para que cada llamada interna trabaje directo con el payload real.
    return response.data.data;
  }
}
