import { Module } from '@nestjs/common';
import { InternalHttpModule } from '@clinica-ms/internal-http';
import { TicketsService } from './tickets.service';
import { TicketsController } from './tickets.controller';

@Module({
  imports: [InternalHttpModule],
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}
