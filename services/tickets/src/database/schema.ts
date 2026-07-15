import { pgTable, pgEnum, uuid, varchar, text, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';

export const ticketTypeEnum = pgEnum('ticket_type', ['emergency', 'outpatient']);
export const ticketPriorityEnum = pgEnum('ticket_priority', [
  'immediate',
  'very_urgent',
  'urgent',
  'normal',
  'non_urgent',
]);
export const ticketStatusEnum = pgEnum('ticket_status', [
  'waiting',
  'called',
  'in_attention',
  'finished',
  'cancelled',
  'no_show',
]);

export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketNumber: varchar('ticket_number', { length: 20 }).notNull().unique(),
    patientId: uuid('patient_id').notNull(),
    type: ticketTypeEnum('type').notNull(),
    priority: ticketPriorityEnum('priority').notNull().default('normal'),
    status: ticketStatusEnum('status').notNull().default('waiting'),
    triageNotes: text('triage_notes'),
    module: varchar('module', { length: 50 }),
    createdBy: uuid('created_by').notNull(),
    calledBy: uuid('called_by'),
    calledAt: timestamp('called_at'),
    attendedAt: timestamp('attended_at'),
    finishedAt: timestamp('finished_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    ticketNumberIdx: uniqueIndex('tickets_number_idx').on(t.ticketNumber),
    patientIdx: index('tickets_patient_idx').on(t.patientId),
    statusIdx: index('tickets_status_idx').on(t.status),
    dateIdx: index('tickets_date_idx').on(t.createdAt),
  }),
);
