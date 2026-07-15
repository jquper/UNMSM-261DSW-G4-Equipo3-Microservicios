import { Module } from '@nestjs/common';
import { InternalHttpModule } from '@clinica-ms/internal-http';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

@Module({
  imports: [InternalHttpModule],
  controllers: [BillingController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
