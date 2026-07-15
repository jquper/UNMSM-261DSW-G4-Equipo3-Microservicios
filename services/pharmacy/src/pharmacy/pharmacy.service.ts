import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { eq, desc, and, count, like, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { RequestUser } from '@clinica-ms/common';
import { pharmacyInventory, medicationOrders, medicationOrderItems } from '../database/schema';
import * as schema from '../database/schema';
import { CreateInventoryItemDto, UpdateInventoryItemDto, DispensePrescriptionDto } from './dto/pharmacy.dto';

@Injectable()
export class PharmacyService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  private getUserProfile(userId: string) {
    return this.internalHttp.get<any>('identity-service', `/api/identity/users/${userId}/public-profile`).catch(() => null);
  }

  private getPrescription(prescriptionId: string) {
    return this.internalHttp.get<any>('prescriptions-service', `/api/prescriptions/${prescriptionId}`).catch(() => null);
  }

  // ── Inventory ─────────────────────────────────────────────────────────────

  async findAllInventory(page = 1, limit = 20, search?: string) {
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];

    if (search) {
      const cond = or(
        like(pharmacyInventory.medicationName, `%${search}%`),
        like(pharmacyInventory.genericName, `%${search}%`),
      );
      if (cond) conditions.push(cond);
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(pharmacyInventory)
        .where(where)
        .orderBy(pharmacyInventory.medicationName)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(pharmacyInventory).where(where),
    ]);

    return { data, total: Number(total), page, limit };
  }

  async findOneInventory(id: string) {
    const [item] = await this.db.select().from(pharmacyInventory).where(eq(pharmacyInventory.id, id)).limit(1);
    if (!item) throw new NotFoundException('Medicamento no encontrado en inventario');
    return item;
  }

  async createInventoryItem(dto: CreateInventoryItemDto) {
    const [item] = await this.db.insert(pharmacyInventory).values(dto).returning();
    return item;
  }

  async updateInventoryItem(id: string, dto: UpdateInventoryItemDto) {
    await this.findOneInventory(id);
    const [updated] = await this.db
      .update(pharmacyInventory)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(pharmacyInventory.id, id))
      .returning();
    return updated;
  }

  async adjustStock(id: string, quantity: number) {
    const item = await this.findOneInventory(id);
    const newStock = item.stock + quantity;
    if (newStock < 0) {
      throw new BadRequestException(`Stock insuficiente. Stock actual: ${item.stock}`);
    }
    const [updated] = await this.db
      .update(pharmacyInventory)
      .set({ stock: newStock, updatedAt: new Date() })
      .where(eq(pharmacyInventory.id, id))
      .returning();
    return updated;
  }

  // ── Dispensation ───────────────────────────────────────────────────────────

  async findAllOrders(page = 1, limit = 20, status?: string) {
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];
    if (status) conditions.push(eq(medicationOrders.status, status as any));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(medicationOrders)
        .where(where)
        .orderBy(desc(medicationOrders.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(medicationOrders).where(where),
    ]);

    const enriched = await Promise.all(
      data.map(async (order) => {
        const user = order.dispensedBy ? await this.getUserProfile(order.dispensedBy) : null;
        return {
          ...order,
          dispensedByUser: user ? { id: user.id, firstName: user.firstName, lastName: user.lastName } : null,
        };
      }),
    );

    return { data: enriched, total: Number(total), page, limit };
  }

  async findOneOrder(id: string) {
    const [order] = await this.db.select().from(medicationOrders).where(eq(medicationOrders.id, id)).limit(1);
    if (!order) throw new NotFoundException('Orden de medicamentos no encontrada');

    const items = await this.db.select().from(medicationOrderItems).where(eq(medicationOrderItems.orderId, id));
    const user = order.dispensedBy ? await this.getUserProfile(order.dispensedBy) : null;

    return {
      ...order,
      dispensedByUser: user ? { id: user.id, firstName: user.firstName, lastName: user.lastName } : null,
      items,
    };
  }

  async dispensePrescription(dto: DispensePrescriptionDto, user: RequestUser) {
    const prescription = await this.getPrescription(dto.prescriptionId);
    if (!prescription) throw new NotFoundException('Receta no encontrada');
    if (prescription.status !== 'active') {
      throw new BadRequestException(`La receta no está activa (estado actual: ${prescription.status})`);
    }

    // Verify stock and calculate total amount
    let totalAmount = 0;
    const resolvedItems: Array<{
      inventoryId: string;
      medicationName: string;
      requestedQuantity: number;
      dispensedQuantity: number;
      unitPrice: string;
      totalPrice: string;
    }> = [];

    for (const item of dto.items) {
      const inv = await this.findOneInventory(item.inventoryId);
      if (inv.stock < item.quantity) {
        throw new BadRequestException(
          `Stock insuficiente para ${inv.medicationName}. Disponible: ${inv.stock}, solicitado: ${item.quantity}`,
        );
      }

      const unitPrice = parseFloat(inv.unitPrice);
      const itemTotal = unitPrice * item.quantity;
      totalAmount += itemTotal;

      resolvedItems.push({
        inventoryId: item.inventoryId,
        medicationName: inv.medicationName,
        requestedQuantity: item.quantity,
        dispensedQuantity: item.quantity,
        unitPrice: inv.unitPrice,
        totalPrice: itemTotal.toFixed(2),
      });
    }

    // Create medication order
    const [order] = await this.db
      .insert(medicationOrders)
      .values({
        prescriptionId: dto.prescriptionId,
        patientId: prescription.patientId,
        dispensedBy: user.id,
        status: 'delivered',
        notes: dto.notes,
        totalAmount: totalAmount.toFixed(2),
        dispensedAt: new Date(),
      })
      .returning();

    // Insert items and decrement stock
    for (const item of resolvedItems) {
      await this.db.insert(medicationOrderItems).values({
        orderId: order.id,
        inventoryId: item.inventoryId,
        medicationName: item.medicationName,
        requestedQuantity: item.requestedQuantity,
        dispensedQuantity: item.dispensedQuantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
      });

      await this.db
        .update(pharmacyInventory)
        .set({
          stock: sql`${pharmacyInventory.stock} - ${item.dispensedQuantity}`,
          updatedAt: new Date(),
        })
        .where(eq(pharmacyInventory.id, item.inventoryId));
    }

    // Update prescription status
    await this.internalHttp.patch(
      'prescriptions-service',
      `/api/prescriptions/${dto.prescriptionId}/status`,
      { status: 'dispensed' },
      {
        headers: {
          'x-user-id': user.id,
          'x-user-role': user.role,
          'x-user-email': user.email,
          'x-session-id': user.sessionId,
        },
      },
    );

    // Auto-create billing account (idempotent)
    await this.internalHttp.post('billing-service', '/api/billing/accounts', { patientId: prescription.patientId });

    // Create billing transaction
    await this.internalHttp.post(
      'billing-service',
      '/api/billing/transactions',
      {
        patientId: prescription.patientId,
        type: 'charge',
        concept: 'medicina',
        amount: totalAmount.toFixed(2),
        description: `Medicamentos despachados - Receta ${dto.prescriptionId.slice(0, 8)}`,
        referenceType: 'prescription',
        referenceId: dto.prescriptionId,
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

    return { order, items: resolvedItems, totalAmount: totalAmount.toFixed(2) };
  }
}
