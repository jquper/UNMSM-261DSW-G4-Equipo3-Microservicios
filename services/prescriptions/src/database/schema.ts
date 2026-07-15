import { pgTable, pgEnum, uuid, date, text, timestamp, index, varchar, integer } from 'drizzle-orm/pg-core';

export const prescriptionStatusEnum = pgEnum('prescription_status', [
  'active',
  'dispensed',
  'expired',
  'cancelled',
]);

export const prescriptions = pgTable(
  'prescriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    medicalRecordId: uuid('medical_record_id').notNull(),
    patientId: uuid('patient_id').notNull(),
    doctorId: uuid('doctor_id').notNull(),
    prescriptionDate: date('prescription_date').notNull(),
    status: prescriptionStatusEnum('status').notNull().default('active'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    patientIdx: index('prescriptions_patient_idx').on(t.patientId),
    dateIdx: index('prescriptions_date_idx').on(t.prescriptionDate),
  }),
);

export const prescriptionItems = pgTable('prescription_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  prescriptionId: uuid('prescription_id')
    .notNull()
    .references(() => prescriptions.id, { onDelete: 'cascade' }),
  medication: varchar('medication', { length: 255 }).notNull(),
  genericName: varchar('generic_name', { length: 255 }),
  presentation: varchar('presentation', { length: 100 }),
  dose: varchar('dose', { length: 100 }).notNull(),
  frequency: varchar('frequency', { length: 100 }).notNull(),
  duration: varchar('duration', { length: 100 }).notNull(),
  quantity: integer('quantity').notNull(),
  route: varchar('route', { length: 50 }),
  instructions: text('instructions'),
});
