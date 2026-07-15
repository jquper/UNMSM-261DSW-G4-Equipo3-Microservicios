import { Controller, Get, Post, Patch, Body, Param, Query, ParseUUIDPipe, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { Roles, CurrentUser, RequestUser } from '@clinica-ms/common';
import { CashRegisterService } from './cash-register.service';
import {
  OpenCashRegisterDto,
  CloseCashRegisterDto,
  CollectPaymentDto,
  UpdateReceiptSeriesDto,
  CreateReceiptSeriesDto,
} from './dto/cash-register.dto';

@Controller('api/cash-register')
export class CashRegisterController {
  constructor(private readonly cashRegisterService: CashRegisterService) {}

  @Get()
  @Roles('admin', 'cashier')
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: string,
  ) {
    return this.cashRegisterService.findAll(page, Math.min(limit, 100), status);
  }

  @Get('my-register')
  @Roles('admin', 'cashier')
  getMyOpenRegister(@CurrentUser() user: RequestUser) {
    return this.cashRegisterService.getMyOpenRegister(user.id);
  }

  @Get(':id')
  @Roles('admin', 'cashier')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashRegisterService.findOne(id);
  }

  @Post('open')
  @Roles('admin', 'cashier')
  openCashRegister(@Body() dto: OpenCashRegisterDto, @CurrentUser() user: RequestUser) {
    return this.cashRegisterService.openCashRegister(dto, user.id);
  }

  @Patch(':id/close')
  @Roles('admin', 'cashier')
  closeCashRegister(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCashRegisterDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.cashRegisterService.closeCashRegister(id, dto, user);
  }

  @Post('collect')
  @Roles('admin', 'cashier')
  collectPayment(@Body() dto: CollectPaymentDto, @CurrentUser() user: RequestUser) {
    return this.cashRegisterService.collectPayment(dto, user);
  }

  @Get('series/list')
  @Roles('admin', 'cashier')
  findAllSeries() {
    return this.cashRegisterService.findAllSeries();
  }

  @Post('series')
  @Roles('admin')
  createSeries(@Body() dto: CreateReceiptSeriesDto) {
    return this.cashRegisterService.createSeries(dto);
  }

  @Patch('series/:id')
  @Roles('admin')
  updateSeries(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReceiptSeriesDto) {
    return this.cashRegisterService.updateSeries(id, dto);
  }
}
