import { IsString, IsUUID, IsOptional, IsDecimal, IsEnum, MaxLength, IsBoolean } from 'class-validator';

export class OpenCashRegisterDto {
  @IsString() @MaxLength(100)
  name: string;

  @IsOptional() @IsDecimal()
  openingBalance?: string;

  @IsOptional() @IsString()
  notes?: string;
}

export class CloseCashRegisterDto {
  @IsDecimal()
  closingBalance: string;

  @IsOptional() @IsString()
  notes?: string;
}

export class CollectPaymentDto {
  @IsUUID()
  transactionId: string;

  @IsEnum(['cash', 'card', 'electronic_wallet', 'transfer'])
  paymentMethod: string;

  @IsEnum(['boleta', 'factura'])
  receiptType: string;

  @IsDecimal()
  amountPaid: string;
}

export class UpdateReceiptSeriesDto {
  @IsOptional() @IsString() @MaxLength(10)
  prefix?: string;

  @IsOptional()
  currentNumber?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateReceiptSeriesDto {
  @IsEnum(['boleta', 'factura'])
  type: string;

  @IsString() @MaxLength(10)
  prefix: string;

  @IsOptional()
  currentNumber?: number;
}
