import { Request, RequestHandler, Response } from 'express';
import { RouteTableService } from '../proxy/route-table.service';
import { JwtVerifierService } from './jwt-verifier.service';
import { SESSION_ID_HEADER, USER_EMAIL_HEADER, USER_ID_HEADER, USER_ROLE_HEADER } from '@clinica-ms/common';

export interface MatchedRouteRequest extends Request {
  matchedRoute?: { pathPrefix: string; serviceName: string; public?: boolean };
}

function notFound(res: Response, path: string) {
  res.status(404).json({
    success: false,
    statusCode: 404,
    error: 'Not Found',
    message: `No hay ninguna ruta del Gateway configurada para "${path}"`,
    timestamp: new Date().toISOString(),
    path,
  });
}

function unauthorized(res: Response, path: string, message: string) {
  res.status(401).json({
    success: false,
    statusCode: 401,
    error: 'Unauthorized',
    message,
    timestamp: new Date().toISOString(),
    path,
  });
}

/**
 * Middleware único de entrada al Gateway: resuelve a qué servicio pertenece
 * la ruta pedida (equivalente al matching de rutas de Spring Cloud Gateway)
 * y, si no es pública, exige y valida el JWT antes de dejar pasar la
 * request hacia el proxy.
 */
export function createGatewayAuthMiddleware(
  routeTable: RouteTableService,
  verifier: JwtVerifierService,
): RequestHandler {
  return async (req: MatchedRouteRequest, res: Response, next) => {
    // req.path viene relativo al punto de montaje ("/api"), por eso se usa
    // originalUrl (la ruta completa tal como la ve el cliente) para el match.
    const fullPath = req.originalUrl.split('?')[0];

    // Nunca confiar en headers de identidad que traiga el propio cliente:
    // se recalculan aquí (o se dejan ausentes en rutas públicas).
    delete req.headers[USER_ID_HEADER];
    delete req.headers[USER_EMAIL_HEADER];
    delete req.headers[USER_ROLE_HEADER];
    delete req.headers[SESSION_ID_HEADER];

    const route = routeTable.match(fullPath);
    if (!route) {
      notFound(res, fullPath);
      return;
    }
    req.matchedRoute = route;

    if (route.public) {
      next();
      return;
    }

    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) {
      unauthorized(res, fullPath, 'Falta el header Authorization: Bearer <token>');
      return;
    }

    try {
      const user = await verifier.verify(token);
      req.headers[USER_ID_HEADER] = user.id;
      req.headers[USER_EMAIL_HEADER] = user.email;
      req.headers[USER_ROLE_HEADER] = user.role;
      req.headers[SESSION_ID_HEADER] = user.sessionId;
      next();
    } catch (err) {
      unauthorized(res, fullPath, (err as Error).message);
    }
  };
}
