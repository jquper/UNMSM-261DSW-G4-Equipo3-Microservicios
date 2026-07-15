import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { HttpExceptionFilter, ResponseInterceptor } from '@clinica-ms/common';
import { loadConsulConfig } from '@clinica-ms/config';
import { DiscoveryService } from '@clinica-ms/service-registry';
import { AppModule } from './app.module';
import { RouteTableService } from './proxy/route-table.service';
import { JwtVerifierService } from './auth/jwt-verifier.service';
import { createGatewayAuthMiddleware } from './auth/gateway-auth.middleware';
import { createServiceProxy } from './proxy/proxy.middleware';

async function bootstrap() {
  await loadConsulConfig('gateway');

  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  const config = app.get(ConfigService);
  const routeTable = app.get(RouteTableService);
  const verifier = app.get(JwtVerifierService);
  const discovery = app.get(DiscoveryService);

  // Todo lo que entra bajo /api pasa primero por el matching de rutas + JWT,
  // y de ahí al proxy hacia el microservicio resuelto en Consul.
  app.use('/api', createGatewayAuthMiddleware(routeTable, verifier), createServiceProxy(discovery, config));

  const port = config.get<number>('PORT', 3000);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`Gateway escuchando en el puerto ${port}`);
}

bootstrap();
