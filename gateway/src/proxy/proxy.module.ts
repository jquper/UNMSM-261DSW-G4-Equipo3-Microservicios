import { Module } from '@nestjs/common';
import { RouteTableService } from './route-table.service';

@Module({
  providers: [RouteTableService],
  exports: [RouteTableService],
})
export class ProxyModule {}
