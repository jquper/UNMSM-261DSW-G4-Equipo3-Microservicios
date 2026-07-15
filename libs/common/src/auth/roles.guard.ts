import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { USER_ROLE_HEADER } from './gateway-secret.guard';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Equivalente al `RolesGuard` del monolito, pero el rol no sale de
 * `request.user` (no hay Passport local aquí) sino del header `X-User-Role`
 * que el Gateway ya calculó y verificó a partir del JWT.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const role = request.headers[USER_ROLE_HEADER];
    if (!requiredRoles.includes(role)) {
      throw new ForbiddenException('No tiene permisos para esta acción');
    }
    return true;
  }
}
