import { pgTable, uuid, text, varchar, date, timestamp, index } from 'drizzle-orm/pg-core';

export const medicalRecords = pgTable(
  'medical_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    patientId: uuid('patient_id').notNull(),
    appointmentId: uuid('appointment_id'),
    emergencyId: uuid('emergency_id'),
    doctorId: uuid('doctor_id').notNull(),
    anamnesis: text('anamnesis'),
    physicalExam: text('physical_exam'),
    diagnosis: text('diagnosis').notNull(),
    diagnosisCie10: varchar('diagnosis_cie10', { length: 10 }),
    treatment: text('treatment'),
    indications: text('indications'),
    labOrders: text('lab_orders'),
    imagingOrders: text('imaging_orders'),
    followUpDate: date('follow_up_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    patientIdx: index('medical_records_patient_idx').on(t.patientId),
  }),
);
