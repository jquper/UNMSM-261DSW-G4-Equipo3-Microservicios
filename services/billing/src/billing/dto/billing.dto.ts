import { IsUUID, IsString, IsEnum, IsOptional, IsDecimal } from 'class-validator';

export enum TransactionType {
  CHARGE = 'charge',
  PAYMENT = 'payment',
  REFUND = 'refund',
}

export enum TransactionConcept {
  EMERGENCIA = 'emergencia',
  CITA = 'cita',
  MEDICINA = 'medicina',
  OTRO = 'otro',
}

export class CreateTransactionDto {
  @IsUUID() patientId: string;
  @IsEnum(TransactionType) type: TransactionType;
  @IsOptional() @IsEnum(TransactionConcept) concept?: TransactionConcept;
  @IsDecimal() amount: string;
  @IsString() description: string;
  @IsOptional() @IsString() referenceType?: string;
  @IsOptional() @IsUUID() referenceId?: string;
}

export class PayTransactionDto {
  @IsOptional() @IsString() receiptNumber?: string;
  @IsOptional() @IsString() paymentMethod?: string;
  @IsOptional() @IsString() receiptType?: string;
  @IsOptional() @IsDecimal() amountPaid?: string;
  @IsOptional() @IsUUID() cashRegisterId?: string;
}

export class PayAllDto {
  @IsOptional() @IsString() receiptNumber?: string;
  @IsOptional() @IsString() paymentMethod?: string;
  @IsOptional() @IsString() receiptType?: string;
  @IsOptional() @IsDecimal() amountPaid?: string;
  @IsOptional() @IsUUID() cashRegisterId?: string;
}

export class CancelTransactionDto {
  @IsString() reason: string;
}

export class EnsureAccountDto {
  @IsUUID() patientId: string;
}
