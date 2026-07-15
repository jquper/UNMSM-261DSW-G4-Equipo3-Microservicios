import { Controller, Post, Get, Delete, Body, Param, Req, HttpCode, HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser, RequestUser } from '@clinica-ms/common';
import { AuthService } from './auth.service';
import { LoginDto, RefreshTokenDto } from './dto/login.dto';

@Controller('api/identity/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Público (ver config/gateway/ROUTES): el cliente todavía no tiene un JWT.
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ipAddress = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || '';
    const userAgent = req.headers['user-agent'] || '';
    return this.authService.login(dto, ipAddress, userAgent);
  }

  // Público: el access token puede estar expirado, por eso viaja el refresh en el body.
  // La verificación real de este token ocurre en authService.refreshTokens (hash en `sessions`),
  // el decode de abajo solo extrae qué sesión/usuario corresponde revisar.
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refreshTokens(@Body() dto: RefreshTokenDto) {
    const payload = JSON.parse(Buffer.from(dto.refreshToken.split('.')[1], 'base64').toString());
    return this.authService.refreshTokens(payload.sub, payload.sessionId, dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUser() user: RequestUser) {
    await this.authService.logout(user.id, user.sessionId);
    return { message: 'Sesión cerrada correctamente' };
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(@CurrentUser() user: RequestUser) {
    await this.authService.logoutAll(user.id);
    return { message: 'Todas las sesiones cerradas' };
  }

  @Get('sessions')
  async getSessions(@CurrentUser() user: RequestUser) {
    return this.authService.getSessions(user.id);
  }

  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.OK)
  async revokeSession(@CurrentUser() user: RequestUser, @Param('sessionId', ParseUUIDPipe) sessionId: string) {
    await this.authService.revokeSession(user.id, sessionId);
    return { message: 'Sesión revocada' };
  }

  @Get('me')
  getMe(@CurrentUser() user: RequestUser) {
    return user;
  }
}
