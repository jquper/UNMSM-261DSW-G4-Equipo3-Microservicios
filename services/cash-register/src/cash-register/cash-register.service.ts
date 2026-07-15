import { Injectable, NotFoundException, BadRequestException, ConflictException, Inject } from '@nestjs/common';
import { eq, desc, and, count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { RequestUser } from '@clinica-ms/common';
import { cashRegisters, receiptSeries } from '../database/schema';
import * as schema from '../database/schema';
import {
  OpenCashRegisterDto,
  CloseCashRegisterDto,
  CollectPaymentDto,
  UpdateReceiptSeriesDto,
  CreateReceiptSeriesDto,
} from './dto/cash-register.dto';

@Injectable()
export class CashRegisterService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  private getUserProfile(userId: string) {
    return this.internalHttp.get<any>('identity-service', `/api/identity/users/${userId}/public-profile`).catch(() => null);
  }

  // ── Cash Registers ─────────────────────────────────────────────────────────

  async findAll(page = 1, limit = 20, status?: string) {
    const offset = (page - 1) * limit;
    const conditions: any[] = [];
    if (status) conditions.push(eq(cashRegisters.status, status as any));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(cashRegisters)
        .where(where)
        .orderBy(desc(cashRegisters.openedAt))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(cashRegisters).where(where),
    ]);

    const enriched = await Promise.all(
      data.map(async (reg) => {
        const user = await this.getUserProfile(reg.assignedUserId);
        return {
          ...reg,
          assignedUser: user ? { id: user.id, firstName: user.firstName, lastName: user.lastName } : null,
        };
      }),
    );

    return { data: enriched, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [register] = await this.db.select().from(cashRegisters).where(eq(cashRegisters.id, id)).limit(1);
    if (!register) throw new NotFoundException('Caja no encontrada');

    const user = await this.getUserProfile(register.assignedUserId);

    // Obtener transacciones desde billing-service
    const transactions = await this.internalHttp
      .get<any[]>('billing-service', `/api/billing/transactions/by-register/${id}`)
      .catch(() => []);

    return {
      ...register,
      assignedUser: user ? { id: user.id, firstName: user.firstName, lastName: user.lastName } : null,
      transactions,
    };
  }

  async openCashRegister(dto: OpenCashRegisterDto, userId: string) {
    // Check if user already has an open register
    const [existing] = await this.db
      .select({ id: cashRegisters.id })
      .from(cashRegisters)
      .where(and(eq(cashRegisters.assignedUserId, userId), eq(cashRegisters.status, 'open')))
      .limit(1);

    if (existing) {
      throw new ConflictException('Ya tienes una caja abierta. Ciérrala antes de abrir una nueva.');
    }

    const [register] = await this.db
      .insert(cashRegisters)
      .values({
        name: dto.name,
        assignedUserId: userId,
        openingBalance: dto.openingBalance ?? '0',
        status: 'open',
        notes: dto.notes,
      })
      .returning();

    return register;
  }

  async closeCashRegister(id: string, dto: CloseCashRegisterDto, user: RequestUser) {
    const [register] = await this.db.select().from(cashRegisters).where(eq(cashRegisters.id, id)).limit(1);

    if (!register) throw new NotFoundException('Caja no encontrada');
    if (register.status === 'closed') {
      throw new BadRequestException('Esta caja ya está cerrada');
    }
    if (register.assignedUserId !== user.id) {
      throw new BadRequestException('Solo el cajero asignado puede cerrar esta caja');
    }

    // Obtener el total recolectado de billing-service
    const billingResponse = await this.internalHttp.get<{ totalCollected: string }>(
      'billing-service',
      `/api/billing/transactions/total-collected/${id}`,
      {
        headers: {
          'x-user-id': user.id,
          'x-user-role': user.role,
          'x-user-email': user.email,
          'x-session-id': user.sessionId,
        },
      },
    );

    const totalCollected = parseFloat(billingResponse.totalCollected || '0');
    const expected = parseFloat(register.openingBalance) + totalCollected;

    const [closed] = await this.db
      .update(cashRegisters)
      .set({
        status: 'closed',
        closingBalance: dto.closingBalance,
        expectedBalance: expected.toFixed(2),
        closedAt: new Date(),
        notes: dto.notes ?? register.notes,
        updatedAt: new Date(),
      })
      .where(eq(cashRegisters.id, id))
      .returning();

    return closed;
  }

  async getMyOpenRegister(userId: string) {
    const [register] = await this.db
      .select()
      .from(cashRegisters)
      .where(and(eq(cashRegisters.assignedUserId, userId), eq(cashRegisters.status, 'open')))
      .limit(1);

    return register ?? null;
  }

  async collectPayment(dto: CollectPaymentDto, user: RequestUser) {
    const [register] = await this.db
      .select()
      .from(cashRegisters)
      .where(and(eq(cashRegisters.assignedUserId, user.id), eq(cashRegisters.status, 'open')))
      .limit(1);

    if (!register) {
      throw new BadRequestException('No tienes una caja abierta. Abre una caja antes de cobrar.');
    }

    // Obtener la transacción de billing-service
    const transaction = await this.internalHttp.get<any>(
      'billing-service',
      `/api/billing/transactions/detail/${dto.transactionId}`,
      {
        headers: {
          'x-user-id': user.id,
          'x-user-role': user.role,
          'x-user-email': user.email,
          'x-session-id': user.sessionId,
        },
      },
    );

    if (!transaction) throw new NotFoundException('Transacción no encontrada');
    if (transaction.status !== 'pending') {
      throw new BadRequestException(`La transacción no está pendiente (estado: ${transaction.status})`);
    }

    const amountPaid = parseFloat(dto.amountPaid);
    const amount = parseFloat(transaction.amount);

    if (amountPaid < amount) {
      throw new BadRequestException(
        `Monto insuficiente. Se debe pagar S/ ${amount.toFixed(2)}, se recibió S/ ${amountPaid.toFixed(2)}`,
      );
    }

    const change = amountPaid - amount;

    // Generate receipt number from series
    const receiptNumber = await this.generateReceiptNumber(dto.receiptType as 'boleta' | 'factura');

    // Registrar el pago en billing-service
    const updatedTransaction = await this.internalHttp.patch<any>(
      'billing-service',
      `/api/billing/transactions/${dto.transactionId}/pay`,
      {
        receiptNumber,
        paymentMethod: dto.paymentMethod,
        receiptType: dto.receiptType,
        amountPaid: dto.amountPaid,
        cashRegisterId: register.id,
      },
      {
        headers: {
          'x-user-id': user.id,
          'x-user-role': user.role,
          'x-user-email': user.email,
          'x-session-id': user.sessionId,
        },
      },
    );

    return {
      transaction: updatedTransaction,
      receiptNumber,
      amountPaid,
      change: change.toFixed(2),
      cashRegisterName: register.name,
    };
  }

  // ── Receipt Series ─────────────────────────────────────────────────────────

  async findAllSeries() {
    return this.db.select().from(receiptSeries).orderBy(receiptSeries.type, receiptSeries.prefix);
  }

  async createSeries(dto: CreateReceiptSeriesDto) {
    const [series] = await this.db
      .insert(receiptSeries)
      .values({
        type: dto.type as any,
        prefix: dto.prefix,
        currentNumber: dto.currentNumber ?? 0,
      })
      .returning();
    return series;
  }

  async updateSeries(id: string, dto: UpdateReceiptSeriesDto) {
    const [series] = await this.db.select().from(receiptSeries).where(eq(receiptSeries.id, id)).limit(1);
    if (!series) throw new NotFoundException('Serie no encontrada');

    const [updated] = await this.db
      .update(receiptSeries)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(receiptSeries.id, id))
      .returning();

    return updated;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private async generateReceiptNumber(type: 'boleta' | 'factura'): Promise<string> {
    const [series] = await this.db
      .select()
      .from(receiptSeries)
      .where(and(eq(receiptSeries.type, type), eq(receiptSeries.isActive, true)))
      .orderBy(receiptSeries.createdAt)
      .limit(1);

    if (!series) {
      const year = new Date().getFullYear();
      const prefix = type === 'boleta' ? 'B' : 'F';
      return `${prefix}${year}-${Date.now().toString().slice(-6)}`;
    }

    const nextNumber = series.currentNumber + 1;

    await this.db
      .update(receiptSeries)
      .set({ currentNumber: nextNumber, updatedAt: new Date() })
      .where(eq(receiptSeries.id, series.id));

    return `${series.prefix}-${String(nextNumber).padStart(8, '0')}`;
  }
}
