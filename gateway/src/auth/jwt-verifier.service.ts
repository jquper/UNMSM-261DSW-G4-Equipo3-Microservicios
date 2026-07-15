import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { REDIS_CLIENT } from '@clinica-ms/common';
import Redis from 'ioredis';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  sessionId: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  sessionId: string;
}

/**
 * Valida el access token en el Gateway (firma + expiración + blacklist en
 * Redis), igual que `backend/src/auth/strategies/jwt.strategy.ts`, pero SIN
 * volver a consultar la tabla `users`: esa tabla es propiedad del servicio
 * `identity` y el Gateway no tiene ni debe tener acceso a su base de datos.
 * Confía en los claims del token una vez que la firma es válida y la sesión
 * no está en la blacklist.
 */
@Injectable()
export class JwtVerifierService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async verify(token: string): Promise<AuthenticatedUser> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }

    const blacklisted = await this.redis.exists(`blacklist:${payload.sessionId}`);
    if (blacklisted) {
      throw new UnauthorizedException('Sesión cerrada');
    }

    return { id: payload.sub, email: payload.email, role: payload.role, sessionId: payload.sessionId };
  }
}
