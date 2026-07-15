import { Controller, Get, Post, Patch, Body, Param, Query, ParseUUIDPipe, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { Roles, CurrentUser, RequestUser } from '@clinica-ms/common';
import { BillingService } from './billing.service';
import {
  CreateTransactionDto,
  PayTransactionDto,
  PayAllDto,
  CancelTransactionDto,
  EnsureAccountDto,
} from './dto/billing.dto';

@Controller('api/billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('debtors')
  @Roles('admin', 'cashier', 'receptionist')
  getDebtors(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.billingService.getDebtors(page, Math.min(limit, 100));
  }

  @Get('account/:patientId')
  getAccount(@Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.billingService.getAccount(patientId);
  }

  // Sin @Roles(): lo usa patients-service (vía InternalHttpService) al registrar
  // un paciente nuevo, para crear su cuenta de facturación en el mismo paso.
  @Post('accounts')
  ensureAccount(@Body() dto: EnsureAccountDto) {
    return this.billingService.ensureAccount(dto.patientId);
  }

  @Get('transactions/:patientId')
  getTransactions(
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: string,
    @Query('concept') concept?: string,
  ) {
    return this.billingService.getTransactions(patientId, page, Math.min(limit, 100), status, concept);
  }

  @Get('transactions/detail/:id')
  @Roles('admin', 'cashier', 'receptionist')
  getTransactionDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.getTransactionDetail(id);
  }

  @Post('transactions')
  @Roles('admin', 'cashier', 'receptionist')
  createTransaction(@Body() dto: CreateTransactionDto, @CurrentUser() user: RequestUser) {
    return this.billingService.createTransaction(dto, user.id);
  }

  @Patch('transactions/:id/pay')
  @Roles('admin', 'cashier')
  payTransaction(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PayTransactionDto) {
    return this.billingService.payTransaction(id, dto);
  }

  @Patch('transactions/:id/cancel')
  @Roles('admin', 'cashier')
  cancelTransaction(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelTransactionDto, @CurrentUser() user: RequestUser) {
    return this.billingService.cancelTransaction(id, dto, user.id);
  }

  @Post('pay-all/:patientId')
  @Roles('admin', 'cashier')
  payAll(@Param('patientId', ParseUUIDPipe) patientId: string, @Body() dto: PayAllDto) {
    return this.billingService.payAll(patientId, dto);
  }

  @Get('transactions/total-collected/:registerId')
  @Roles('admin', 'cashier')
  getTotalCollectedForRegister(@Param('registerId', ParseUUIDPipe) registerId: string) {
    return this.billingService.getTotalCollectedForRegister(registerId);
  }

  @Get('transactions/by-register/:registerId')
  @Roles('admin', 'cashier')
  getTransactionsByRegister(@Param('registerId', ParseUUIDPipe) registerId: string) {
    return this.billingService.getTransactionsByRegister(registerId);
  }

  @Get('receipt/:receiptNumber')
  @Roles('admin', 'cashier', 'receptionist')
  getReceipt(@Param('receiptNumber') receiptNumber: string) {
    return this.billingService.getReceipt(receiptNumber);
  }
}
