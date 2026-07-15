import { IsString, IsUUID, IsOptional, IsInt, IsDecimal, Min, MaxLength, IsDateString, IsBoolean, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateInventoryItemDto {
  @IsString() @MaxLength(255)
  medicationName: string;

  @IsOptional() @IsString() @MaxLength(255)
  genericName?: string;

  @IsOptional() @IsString() @MaxLength(100)
  presentation?: string;

  @IsOptional() @IsString() @MaxLength(100)
  concentration?: string;

  @IsOptional() @IsString() @MaxLength(255)
  laboratoryName?: string;

  @IsInt() @Min(0)
  stock: number;

  @IsOptional() @IsInt() @Min(0)
  minStock?: number;

  @IsDecimal()
  unitPrice: string;

  @IsOptional() @IsDateString()
  expirationDate?: string;

  @IsOptional() @IsString() @MaxLength(50)
  lotNumber?: string;

  @IsOptional() @IsString() @MaxLength(100)
  location?: string;
}

export class UpdateInventoryItemDto {
  @IsOptional() @IsInt() @Min(0)
  stock?: number;

  @IsOptional() @IsDecimal()
  unitPrice?: string;

  @IsOptional() @IsInt() @Min(0)
  minStock?: number;

  @IsOptional() @IsDateString()
  expirationDate?: string;

  @IsOptional() @IsString() @MaxLength(50)
  lotNumber?: string;

  @IsOptional() @IsString() @MaxLength(100)
  location?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class AdjustStockDto {
  @IsInt()
  quantity: number;

  @IsOptional() @IsString()
  reason?: string;
}

export class DispenseItemDto {
  @IsUUID()
  inventoryId: string;

  @IsInt() @Min(1)
  quantity: number;
}

export class DispensePrescriptionDto {
  @IsUUID()
  prescriptionId: string;

  @ValidateNested({ each: true })
  @Type(() => DispenseItemDto)
  items: DispenseItemDto[];

  @IsOptional() @IsString()
  notes?: string;
}
