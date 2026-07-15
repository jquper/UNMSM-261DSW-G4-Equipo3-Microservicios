import { pgTable, pgEnum, uuid, varchar, integer, boolean, timestamp, decimal, text, index } from 'drizzle-orm/pg-core';

export const receiptTypeEnum = pgEnum('receipt_type', ['boleta', 'factura']);
export const cashRegisterStatusEnum = pgEnum('cash_register_status', ['open', 'closed']);

export const receiptSeries = pgTable('receipt_series', {
  id: uuid('id').defaultRandom().primaryKey(),
  type: receiptTypeEnum('type').notNull(),
  prefix: varchar('prefix', { length: 10 }).notNull(),
  currentNumber: integer('current_number').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const cashRegisters = pgTable(
  'cash_registers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 100 }).notNull(),
    assignedUserId: uuid('assigned_user_id').notNull(),
    status: cashRegisterStatusEnum('status').notNull().default('open'),
    openingBalance: decimal('opening_balance', { precision: 12, scale: 2 }).notNull().default('0'),
    closingBalance: decimal('closing_balance', { precision: 12, scale: 2 }),
    expectedBalance: decimal('expected_balance', { precision: 12, scale: 2 }),
    openedAt: timestamp('opened_at').defaultNow().notNull(),
    closedAt: timestamp('closed_at'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    statusIdx: index('cash_registers_status_idx').on(t.status),
    userIdx: index('cash_registers_user_idx').on(t.assignedUserId),
  }),
);
