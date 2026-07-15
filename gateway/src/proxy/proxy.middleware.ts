import { RequestHandler } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { ConfigService } from '@nestjs/config';
import { DiscoveryService } from '@clinica-ms/service-registry';
import { GATEWAY_SECRET_HEADER } from '@clinica-ms/common';
import { MatchedRouteRequest } from '../auth/gateway-auth.middleware';

/**
 * Proxy dinámico hacia los microservicios internos: resuelve la instancia
 * sana vía Consul (equivalente a `lb://<service>` en el demo Java) y agrega
 * el secreto compartido que exige el `GatewaySecretGuard` de cada servicio,
 * más los headers de identidad ya calculados por el middleware de auth.
 */
export function createServiceProxy(discovery: DiscoveryService, config: ConfigService): RequestHandler {
  return createProxyMiddleware({
    changeOrigin: true,
    // Al montarse en app.use('/api', ...), Express ya recortó el prefijo "/api"
    // de req.url; se restaura aquí para que el servicio interno reciba la
    // misma ruta completa que vio el cliente (p.ej. /api/echo/ping).
    pathRewrite: (_path, req: MatchedRouteRequest) => {
      let rewritten = req.originalUrl.split('?')[0];
      if (rewritten.startsWith('/api/v1/auth')) {
        rewritten = rewritten.replace('/api/v1/auth', '/api/identity/auth');
      } else if (rewritten.startsWith('/api/v1/')) {
        rewritten = rewritten.replace('/api/v1/', '/api/');
      }
      return rewritten;
    },
    router: async (req: MatchedRouteRequest) => {
      if (!req.matchedRoute) {
        throw new Error('Ruta no resuelta antes de llegar al proxy');
      }
      return discovery.resolve(req.matchedRoute.serviceName);
    },
    on: {
      proxyReq: (proxyReq) => {
        proxyReq.setHeader(GATEWAY_SECRET_HEADER, config.getOrThrow<string>('GATEWAY_SHARED_SECRET'));
      },
    },
  });
}
