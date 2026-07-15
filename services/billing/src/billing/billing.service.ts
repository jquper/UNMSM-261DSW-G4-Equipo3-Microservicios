import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { eq, desc, and, count, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { billingAccounts, billingTransactions } from '../database/schema';
import * as schema from '../database/schema';
import { CreateTransactionDto, PayTransactionDto, PayAllDto, CancelTransactionDto } from './dto/billing.dto';

interface PatientSummary {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string;
  phone: string | null;
}

@Injectable()
export class BillingService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  private getPatient(patientId: string) {
    return this.internalHttp.get<PatientSummary>('patients-service', `/api/patients/${patientId}`);
  }

  async getAccount(patientId: string) {
    const [account] = await this.db.select().from(billingAccounts).where(eq(billingAccounts.patientId, patientId)).limit(1);
    if (!account) throw new NotFoundException('Cuenta de facturación no encontrada');
    return account;
  }

  /** Idempotente: usado por patients-service al registrar un paciente y también internamente al crear cargos. */
  async ensureAccount(patientId: string) {
    await this.db.insert(billingAccounts).values({ patientId }).onConflictDoNothing();
    return this.getAccount(patientId);
  }

  async getTransactions(patientId: string, page = 1, limit = 20, status?: string, concept?: string) {
    const offset = (page - 1) * limit;
    const conditions: any[] = [eq(billingTransactions.patientId, patientId)];
    if (status) conditions.push(eq(billingTransactions.status, status as any));
    if (concept) conditions.push(eq(billingTransactions.concept, concept as any));

    const where = and(...conditions);

    const [data, [{ total }]] = await Promise.all([
      this.db.select().from(billingTransactions).where(where).orderBy(desc(billingTransactions.createdAt)).limit(limit).offset(offset),
      this.db.select({ total: count() }).from(billingTransactions).where(where),
    ]);

    return { data, total: Number(total), page, limit };
  }

  async createTransaction(dto: CreateTransactionDto, createdBy: string) {
    await this.db.insert(billingAccounts).values({ patientId: dto.patientId }).onConflictDoNothing();

    const [account] = await this.db
      .select({ id: billingAccounts.id })
      .from(billingAccounts)
      .where(eq(billingAccounts.patientId, dto.patientId))
      .limit(1);

    const [transaction] = await this.db
      .insert(billingTransactions)
      .values({
        accountId: account.id,
        patientId: dto.patientId,
        type: dto.type as any,
        concept: (dto.concept as any) ?? 'otro',
        amount: dto.amount,
        description: dto.description,
        referenceType: dto.referenceType,
        referenceId: dto.referenceId,
        status: 'pending',
        createdBy,
      })
      .returning();

    await this.recalculateBalance(dto.patientId);
    return transaction;
  }

  async payTransaction(id: string, dto: PayTransactionDto) {
    const [transaction] = await this.db.select().from(billingTransactions).where(eq(billingTransactions.id, id)).limit(1);

    if (!transaction) throw new NotFoundException('Transacción no encontrada');
    if (transaction.status !== 'pending') {
      throw new BadRequestException(`La transacción no está pendiente (estado: ${transaction.status})`);
    }

    const year = new Date().getFullYear();
    const receiptNumber = dto.receiptNumber || `REC-${year}-${Date.now().toString().slice(-6)}`;

    const amountPaid = dto.amountPaid ? parseFloat(dto.amountPaid) : parseFloat(transaction.amount);
    const change = amountPaid - parseFloat(transaction.amount);

    const [updated] = await this.db
      .update(billingTransactions)
      .set({
        status: 'paid',
        paidAt: new Date(),
        receiptNumber,
        paymentMethod: dto.paymentMethod as any,
        receiptType: dto.receiptType as any,
        cashRegisterId: dto.cashRegisterId,
        amountPaid: amountPaid.toFixed(2),
        change: change >= 0 ? change.toFixed(2) : '0',
        updatedAt: new Date(),
      })
      .where(eq(billingTransactions.id, id))
      .returning();

    await this.recalculateBalance(transaction.patientId);
    return updated;
  }

  async payAll(patientId: string, dto: PayAllDto) {
    const pending = await this.db
      .select()
      .from(billingTransactions)
      .where(and(eq(billingTransactions.patientId, patientId), eq(billingTransactions.status, 'pending')));

    if (pending.length === 0) {
      throw new BadRequestException('No hay transacciones pendientes para este paciente');
    }

    const year = new Date().getFullYear();
    const receiptNumber = dto.receiptNumber || `REC-${year}-${Date.now().toString().slice(-6)}`;
    const now = new Date();
    const totalAmount = pending.reduce((s, t) => s + parseFloat(t.amount), 0);
    const amountPaid = dto.amountPaid ? parseFloat(dto.amountPaid) : totalAmount;
    const change = amountPaid - totalAmount;

    await this.db
      .update(billingTransactions)
      .set({
        status: 'paid',
        paidAt: now,
        receiptNumber,
        paymentMethod: dto.paymentMethod as any,
        receiptType: dto.receiptType as any,
        cashRegisterId: dto.cashRegisterId,
        amountPaid: amountPaid.toFixed(2),
        change: change >= 0 ? change.toFixed(2) : '0',
        updatedAt: now,
      })
      .where(and(eq(billingTransactions.patientId, patientId), eq(billingTransactions.status, 'pending')));

    await this.recalculateBalance(patientId);
    return this.getReceipt(receiptNumber);
  }

  async cancelTransaction(id: string, dto: CancelTransactionDto, cancelledBy: string) {
    const [transaction] = await this.db.select().from(billingTransactions).where(eq(billingTransactions.id, id)).limit(1);

    if (!transaction) throw new NotFoundException('Transacción no encontrada');
    if (transaction.status === 'cancelled') {
      throw new BadRequestException('La transacción ya está anulada');
    }

    const [cancelled] = await this.db
      .update(billingTransactions)
      .set({
        status: 'cancelled',
        cancelledAt: new Date(),
        cancellationReason: dto.reason,
        cancelledBy,
        updatedAt: new Date(),
      })
      .where(eq(billingTransactions.id, id))
      .returning();

    await this.recalculateBalance(transaction.patientId);
    return cancelled;
  }

  async getTransactionDetail(id: string) {
    const [transaction] = await this.db.select().from(billingTransactions).where(eq(billingTransactions.id, id)).limit(1);
    if (!transaction) throw new NotFoundException('Transacción no encontrada');
    return transaction;
  }

  async getReceipt(receiptNumber: string) {
    const items = await this.db.select().from(billingTransactions).where(eq(billingTransactions.receiptNumber, receiptNumber));
    if (items.length === 0) throw new NotFoundException('Comprobante no encontrado');

    const patient = await this.getPatient(items[0].patientId);
    const total = items.reduce((sum, t) => sum + parseFloat(t.amount), 0);

    return {
      receiptNumber,
      receiptType: items[0].receiptType,
      paymentMethod: items[0].paymentMethod,
      patient,
      items,
      total: total.toFixed(2),
      amountPaid: items[0].amountPaid,
      change: items[0].change,
      paidAt: items[0].paidAt,
    };
  }

  async getDebtors(page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    const accounts = await this.db
      .select()
      .from(billingAccounts)
      .where(sql`CAST(${billingAccounts.balance} AS DECIMAL) > 0`)
      .orderBy(desc(billingAccounts.balance))
      .limit(limit)
      .offset(offset);

    return Promise.all(
      accounts.map(async (account) => ({
        account,
        patient: await this.getPatient(account.patientId),
      })),
    );
  }

  async getTotalCollectedForRegister(registerId: string) {
    const [{ total }] = await this.db
      .select({
        total: sql<string>`COALESCE(SUM(CAST(amount AS DECIMAL)), 0)`,
      })
      .from(billingTransactions)
      .where(
        and(
          eq(billingTransactions.cashRegisterId, registerId),
          eq(billingTransactions.status, 'paid'),
        ),
      );
    return { totalCollected: total || '0' };
  }

  async getTransactionsByRegister(registerId: string) {
    return this.db
      .select()
      .from(billingTransactions)
      .where(eq(billingTransactions.cashRegisterId, registerId))
      .orderBy(desc(billingTransactions.paidAt));
  }

  private async recalculateBalance(patientId: string) {
    const [result] = await this.db
      .select({
        totalCharged: sql<string>`COALESCE(SUM(CASE WHEN type = 'charge' AND status != 'cancelled' THEN CAST(amount AS DECIMAL) ELSE 0 END), 0)`,
        totalPaid: sql<string>`COALESCE(SUM(CASE WHEN type IN ('payment', 'refund') AND status = 'paid' THEN CAST(amount AS DECIMAL) ELSE 0 END), 0)`,
      })
      .from(billingTransactions)
      .where(eq(billingTransactions.patientId, patientId));

    const charged = parseFloat(result?.totalCharged ?? '0');
    const paid = parseFloat(result?.totalPaid ?? '0');
    const balance = Math.max(0, charged - paid);

    await this.db
      .update(billingAccounts)
      .set({ balance: String(balance), totalCharged: String(charged), totalPaid: String(paid), updatedAt: new Date() })
      .where(eq(billingAccounts.patientId, patientId));
  }
}
