import { Module } from '@nestjs/common';
import { InternalHttpModule } from '@clinica-ms/internal-http';
import { MedicalRecordsService } from './medical-records.service';
import { MedicalRecordsController } from './medical-records.controller';

@Module({
  imports: [InternalHttpModule],
  controllers: [MedicalRecordsController],
  providers: [MedicalRecordsService],
})
export class MedicalRecordsModule {}
