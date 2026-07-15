import { IsString, IsUUID, IsOptional, IsDecimal, MaxLength, IsBoolean, IsEnum } from 'class-validator';

export enum DoctorAvailability {
  AVAILABLE = 'available',
  BUSY = 'busy',
  OFF_DUTY = 'off_duty',
}

export class CreateDoctorDto {
  @IsUUID()
  userId: string;

  @IsUUID()
  specialtyId: string;

  @IsString()
  @MaxLength(20)
  cmp: string;

  @IsOptional()
  @IsDecimal()
  consultationFee?: string;

  @IsOptional()
  schedule?: Record<string, any>;
}

export class UpdateDoctorDto {
  @IsOptional() @IsUUID() specialtyId?: string;
  @IsOptional() @IsDecimal() consultationFee?: string;
  @IsOptional() schedule?: Record<string, any>;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateAvailabilityDto {
  @IsEnum(DoctorAvailability)
  availabilityStatus: DoctorAvailability;

  @IsOptional() @IsBoolean()
  isAvailable?: boolean;
}
