import { Controller, Get, Post, Patch, Body, Param, Query, ParseUUIDPipe, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { Roles, CurrentUser, RequestUser } from '@clinica-ms/common';
import { PharmacyService } from './pharmacy.service';
import {
  CreateInventoryItemDto,
  UpdateInventoryItemDto,
  AdjustStockDto,
  DispensePrescriptionDto,
} from './dto/pharmacy.dto';

@Controller('api/pharmacy')
export class PharmacyController {
  constructor(private readonly pharmacyService: PharmacyService) {}

  // ── Inventory ─────────────────────────────────────────────────────────────

  @Get('inventory')
  findAllInventory(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ) {
    return this.pharmacyService.findAllInventory(page, Math.min(limit, 100), search);
  }

  @Get('inventory/:id')
  findOneInventory(@Param('id', ParseUUIDPipe) id: string) {
    return this.pharmacyService.findOneInventory(id);
  }

  @Post('inventory')
  @Roles('admin', 'pharmacist')
  createInventoryItem(@Body() dto: CreateInventoryItemDto) {
    return this.pharmacyService.createInventoryItem(dto);
  }

  @Patch('inventory/:id')
  @Roles('admin', 'pharmacist')
  updateInventoryItem(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateInventoryItemDto) {
    return this.pharmacyService.updateInventoryItem(id, dto);
  }

  @Post('inventory/:id/adjust-stock')
  @Roles('admin', 'pharmacist')
  adjustStock(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdjustStockDto) {
    return this.pharmacyService.adjustStock(id, dto.quantity);
  }

  // ── Dispensation ───────────────────────────────────────────────────────────

  @Get('orders')
  @Roles('admin', 'pharmacist')
  findAllOrders(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: string,
  ) {
    return this.pharmacyService.findAllOrders(page, Math.min(limit, 100), status);
  }

  @Get('orders/:id')
  @Roles('admin', 'pharmacist')
  findOneOrder(@Param('id', ParseUUIDPipe) id: string) {
    return this.pharmacyService.findOneOrder(id);
  }

  @Post('dispense')
  @Roles('admin', 'pharmacist')
  dispensePrescription(@Body() dto: DispensePrescriptionDto, @CurrentUser() user: RequestUser) {
    return this.pharmacyService.dispensePrescription(dto, user);
  }
}
