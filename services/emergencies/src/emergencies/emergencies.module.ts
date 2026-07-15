import { Module } from '@nestjs/common';
import { InternalHttpModule } from '@clinica-ms/internal-http';
import { EmergenciesService } from './emergencies.service';
import { EmergenciesController } from './emergencies.controller';

@Module({
  imports: [InternalHttpModule],
  controllers: [EmergenciesController],
  providers: [EmergenciesService],
})
export class EmergenciesModule {}
