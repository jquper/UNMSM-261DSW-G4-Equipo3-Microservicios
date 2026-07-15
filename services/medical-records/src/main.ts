import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpExceptionFilter, ResponseInterceptor } from '@clinica-ms/common';
import { loadConsulConfig } from '@clinica-ms/config';
import { AppModule } from './app.module';

async function bootstrap() {
  await loadConsulConfig('medical-records-service');

  const app = await NestFactory.create(AppModule);
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  const config = app.get(ConfigService);
  const port = config.get<number>('PORT', 4000);
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`medical-records-service escuchando en el puerto ${port}`);
}

bootstrap();
