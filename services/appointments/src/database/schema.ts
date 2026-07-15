import { pgTable, pgEnum, uuid, date, time, integer, text, decimal, timestamp, index } from 'drizzle-orm/pg-core';

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'scheduled',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
]);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    patientId: uuid('patient_id').notNull(),
    doctorId: uuid('doctor_id').notNull(),
    specialtyId: uuid('specialty_id').notNull(),
    ticketId: uuid('ticket_id'),
    appointmentDate: date('appointment_date').notNull(),
    appointmentTime: time('appointment_time').notNull(),
    durationMinutes: integer('duration_minutes').notNull().default(20),
    status: appointmentStatusEnum('status').notNull().default('scheduled'),
    reason: text('reason'),
    notes: text('notes'),
    fee: decimal('fee', { precision: 10, scale: 2 }),
    createdBy: uuid('created_by').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    patientIdx: index('appointments_patient_idx').on(t.patientId),
    doctorDateIdx: index('appointments_doctor_date_idx').on(t.doctorId, t.appointmentDate),
  }),
);
