import { Module } from '@nestjs/common';
import { InternalHttpModule } from '@clinica-ms/internal-http';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';

@Module({
  imports: [InternalHttpModule],
  controllers: [PatientsController],
  providers: [PatientsService],
  exports: [PatientsService],
})
export class PatientsModule {}
