import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { IS_PUBLIC_KEY } from './public.decorator';

export const GATEWAY_SECRET_HEADER = 'x-internal-gateway-secret';
export const USER_ID_HEADER = 'x-user-id';
export const USER_EMAIL_HEADER = 'x-user-email';
export const USER_ROLE_HEADER = 'x-user-role';
export const SESSION_ID_HEADER = 'x-session-id';

/**
 * Equivalente al `GatewayRequestFilter` del demo Java (bloquea acceso directo
 * a un servicio saltándose el Gateway), reforzado con un secreto compartido
 * en vez de un header de texto plano adivinable.
 */
@Injectable()
export class GatewaySecretGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const expected = this.config.getOrThrow<string>('GATEWAY_SHARED_SECRET');
    const received = request.headers[GATEWAY_SECRET_HEADER];

    if (received !== expected) {
      throw new UnauthorizedException('Acceso directo no permitido, use el Gateway');
    }
    return true;
  }
}
