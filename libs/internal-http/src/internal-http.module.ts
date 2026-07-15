import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { InternalHttpService } from './internal-http.service';

/**
 * Requiere que la app también cargue `ServiceRegistryModule.forRoot()`
 * (expone `DiscoveryService` de forma global) — ver libs/service-registry.
 */
@Module({
  imports: [HttpModule.register({ timeout: 5000 })],
  providers: [InternalHttpService],
  exports: [InternalHttpService],
})
export class InternalHttpModule {}
