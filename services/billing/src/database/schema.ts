import { pgTable, pgEnum, uuid, varchar, text, decimal, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';

// Tablas propiedad de este servicio. `patientId`/`createdBy`/`cancelledBy` referencian
// filas de otros servicios (patients, identity) — UUID suelto, sin FK real entre bases.

export const transactionTypeEnum = pgEnum('transaction_type', ['charge', 'payment', 'refund']);
export const transactionStatusEnum = pgEnum('transaction_status', ['pending', 'paid', 'cancelled', 'refunded']);
export const transactionConceptEnum = pgEnum('transaction_concept', ['emergencia', 'cita', 'medicina', 'otro']);
export const paymentMethodEnum = pgEnum('payment_method', ['cash', 'card', 'electronic_wallet', 'transfer']);
export const receiptTypeEnum = pgEnum('receipt_type', ['boleta', 'factura']);

export const billingAccounts = pgTable(
  'billing_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    patientId: uuid('patient_id').notNull().unique(),
    balance: decimal('balance', { precision: 12, scale: 2 }).notNull().default('0'),
    totalCharged: decimal('total_charged', { precision: 12, scale: 2 }).notNull().default('0'),
    totalPaid: decimal('total_paid', { precision: 12, scale: 2 }).notNull().default('0'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    patientIdx: uniqueIndex('billing_accounts_patient_idx').on(t.patientId),
  }),
);

export const billingTransactions = pgTable(
  'billing_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => billingAccounts.id),
    patientId: uuid('patient_id').notNull(),
    type: transactionTypeEnum('type').notNull(),
    concept: transactionConceptEnum('concept').notNull().default('otro'),
    amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
    description: text('description').notNull(),
    referenceType: varchar('reference_type', { length: 50 }),
    referenceId: uuid('reference_id'),
    status: transactionStatusEnum('status').notNull().default('pending'),
    paymentMethod: paymentMethodEnum('payment_method'),
    receiptType: receiptTypeEnum('receipt_type'),
    receiptNumber: varchar('receipt_number', { length: 50 }),
    cashRegisterId: uuid('cash_register_id'),
    amountPaid: decimal('amount_paid', { precision: 12, scale: 2 }),
    change: decimal('change', { precision: 12, scale: 2 }),
    paidAt: timestamp('paid_at'),
    cancelledAt: timestamp('cancelled_at'),
    cancellationReason: text('cancellation_reason'),
    cancelledBy: uuid('cancelled_by'),
    createdBy: uuid('created_by').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    accountIdx: index('billing_transactions_account_idx').on(t.accountId),
    patientIdx: index('billing_transactions_patient_idx').on(t.patientId),
    statusIdx: index('billing_transactions_status_idx').on(t.status),
    conceptIdx: index('billing_transactions_concept_idx').on(t.concept),
  }),
);
