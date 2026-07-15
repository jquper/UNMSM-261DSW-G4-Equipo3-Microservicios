import { Controller, Get, Post, Patch, Body, Param, Query, ParseUUIDPipe, ParseIntPipe, DefaultValuePipe } from '@nestjs/common';
import { Roles, CurrentUser, RequestUser } from '@clinica-ms/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto, UpdateTicketStatusDto } from './dto/ticket.dto';

@Controller('api/tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('date') date?: string,
  ) {
    return this.ticketsService.findAll(page, Math.min(limit, 100), { status, type, date });
  }

  @Get('today-stats')
  getTodayStats() {
    return this.ticketsService.getTodayStats();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.ticketsService.findOne(id);
  }

  @Post()
  @Roles('admin', 'receptionist', 'nurse')
  create(@Body() dto: CreateTicketDto, @CurrentUser() user: RequestUser) {
    return this.ticketsService.create(dto, user.id);
  }

  @Patch(':id/status')
  @Roles('admin', 'nurse', 'doctor')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketStatusDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.ticketsService.updateStatus(id, dto, user.id);
  }
}
