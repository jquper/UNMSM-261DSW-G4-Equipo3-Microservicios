import { Controller, Get, Post, Patch, Body, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { Roles } from '@clinica-ms/common';
import { DoctorsService } from './doctors.service';
import { CreateDoctorDto, UpdateDoctorDto, UpdateAvailabilityDto } from './dto/doctor.dto';

@Controller('api/doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get()
  findAll(
    @Query('specialtyId') specialtyId?: string,
    @Query('availabilityStatus') availabilityStatus?: string,
    @Query('isAvailable') isAvailableStr?: string,
  ) {
    const isAvailable = isAvailableStr === 'true' ? true : isAvailableStr === 'false' ? false : undefined;
    return this.doctorsService.findAll(specialtyId, availabilityStatus, isAvailable);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.doctorsService.findOne(id);
  }

  @Post()
  @Roles('admin')
  create(@Body() dto: CreateDoctorDto) {
    return this.doctorsService.create(dto);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDoctorDto) {
    return this.doctorsService.update(id, dto);
  }

  @Patch(':id/availability')
  @Roles('admin', 'doctor', 'receptionist')
  updateAvailability(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAvailabilityDto) {
    return this.doctorsService.updateAvailability(id, dto);
  }
}
