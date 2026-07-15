import { pgTable, pgEnum, uuid, varchar, integer, decimal, date, boolean, timestamp, index } from 'drizzle-orm/pg-core';

export const medicationOrderStatusEnum = pgEnum('medication_order_status', [
  'pending',
  'ready',
  'delivered',
  'cancelled',
]);

export const pharmacyInventory = pgTable(
  'pharmacy_inventory',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    medicationName: varchar('medication_name', { length: 255 }).notNull(),
    genericName: varchar('generic_name', { length: 255 }),
    presentation: varchar('presentation', { length: 100 }),
    concentration: varchar('concentration', { length: 100 }),
    laboratoryName: varchar('laboratory_name', { length: 255 }),
    stock: integer('stock').notNull().default(0),
    minStock: integer('min_stock').notNull().default(5),
    unitPrice: decimal('unit_price', { precision: 10, scale: 2 }).notNull(),
    expirationDate: date('expiration_date'),
    lotNumber: varchar('lot_number', { length: 50 }),
    location: varchar('location', { length: 100 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    nameIdx: index('pharmacy_inventory_name_idx').on(t.medicationName),
    stockIdx: index('pharmacy_inventory_stock_idx').on(t.stock),
  }),
);

export const medicationOrders = pgTable(
  'medication_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    prescriptionId: uuid('prescription_id').notNull(),
    patientId: uuid('patient_id').notNull(),
    dispensedBy: uuid('dispensed_by'),
    status: medicationOrderStatusEnum('status').notNull().default('pending'),
    notes: varchar('notes', { length: 255 }),
    totalAmount: decimal('total_amount', { precision: 10, scale: 2 }).notNull().default('0'),
    dispensedAt: timestamp('dispensed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    prescriptionIdx: index('medication_orders_prescription_idx').on(t.prescriptionId),
    patientIdx: index('medication_orders_patient_idx').on(t.patientId),
    statusIdx: index('medication_orders_status_idx').on(t.status),
  }),
);

export const medicationOrderItems = pgTable('medication_order_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => medicationOrders.id, { onDelete: 'cascade' }),
  inventoryId: uuid('inventory_id').references(() => pharmacyInventory.id),
  medicationName: varchar('medication_name', { length: 255 }).notNull(),
  requestedQuantity: integer('requested_quantity').notNull(),
  dispensedQuantity: integer('dispensed_quantity').notNull().default(0),
  unitPrice: decimal('unit_price', { precision: 10, scale: 2 }).notNull(),
  totalPrice: decimal('total_price', { precision: 10, scale: 2 }).notNull(),
});
