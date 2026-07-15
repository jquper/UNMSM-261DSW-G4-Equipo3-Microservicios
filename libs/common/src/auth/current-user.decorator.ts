import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { SESSION_ID_HEADER, USER_EMAIL_HEADER, USER_ID_HEADER, USER_ROLE_HEADER } from './gateway-secret.guard';

export interface RequestUser {
  id: string;
  email: string;
  role: string;
  sessionId: string;
}

/**
 * Equivalente al `@CurrentUser()` del monolito: en vez de leer `request.user`
 * (poblado por un Passport Strategy local), lee los headers de identidad que
 * el Gateway ya validó y reenvió (`X-User-Id/Email/Role/Session-Id`).
 */
export const CurrentUser = createParamDecorator(
  (field: keyof RequestUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user: RequestUser = {
      id: request.headers[USER_ID_HEADER],
      email: request.headers[USER_EMAIL_HEADER],
      role: request.headers[USER_ROLE_HEADER],
      sessionId: request.headers[SESSION_ID_HEADER],
    };
    return field ? user[field] : user;
  },
);
