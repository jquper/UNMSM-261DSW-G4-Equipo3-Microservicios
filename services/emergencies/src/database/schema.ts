import { pgTable, pgEnum, uuid, integer, text, jsonb, varchar, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const emergencyStatusEnum = pgEnum('emergency_status', [
  'active',
  'in_treatment',
  'observation',
  'discharged',
  'transferred',
  'deceased',
]);

export const emergencies = pgTable(
  'emergencies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    patientId: uuid('patient_id').notNull(),
    ticketId: uuid('ticket_id').notNull().unique(),
    doctorId: uuid('doctor_id'),
    arrivalTime: timestamp('arrival_time').defaultNow().notNull(),
    triageLevel: integer('triage_level').notNull(),
    chiefComplaint: text('chief_complaint').notNull(),
    vitalSigns: jsonb('vital_signs'),
    status: emergencyStatusEnum('status').notNull().default('active'),
    bed: varchar('bed', { length: 20 }),
    dischargeTime: timestamp('discharge_time'),
    dischargeType: varchar('discharge_type', { length: 50 }),
    dischargeNotes: text('discharge_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    ticketIdx: uniqueIndex('emergencies_ticket_idx').on(t.ticketId),
  }),
);
