import { Module } from '@nestjs/common';
import { InternalHttpModule } from '@clinica-ms/internal-http';
import { AppointmentsService } from './appointments.service';
import { AppointmentsController } from './appointments.controller';

@Module({
  imports: [InternalHttpModule],
  controllers: [AppointmentsController],
  providers: [AppointmentsService],
})
export class AppointmentsModule {}
