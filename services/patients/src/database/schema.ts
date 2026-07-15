import { pgTable, pgEnum, uuid, varchar, text, boolean, timestamp, date, index, uniqueIndex } from 'drizzle-orm/pg-core';

// Única tabla propiedad de este servicio (sin FKs, igual que en el monolito).

export const documentTypeEnum = pgEnum('document_type', ['DNI', 'CE', 'PASAPORTE', 'RUC']);
export const genderEnum = pgEnum('gender', ['M', 'F', 'OTRO']);
export const bloodTypeEnum = pgEnum('blood_type', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);

export const patients = pgTable(
  'patients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hcNumber: varchar('hc_number', { length: 20 }).unique(),
    documentType: documentTypeEnum('document_type').notNull(),
    documentNumber: varchar('document_number', { length: 20 }).notNull(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    birthDate: date('birth_date').notNull(),
    gender: genderEnum('gender').notNull(),
    phone: varchar('phone', { length: 20 }),
    email: varchar('email', { length: 255 }),
    address: text('address'),
    district: varchar('district', { length: 100 }),
    bloodType: bloodTypeEnum('blood_type'),
    allergies: text('allergies'),
    chronicConditions: text('chronic_conditions'),
    emergencyContactName: varchar('emergency_contact_name', { length: 200 }),
    emergencyContactPhone: varchar('emergency_contact_phone', { length: 20 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    documentIdx: uniqueIndex('patients_document_idx').on(t.documentType, t.documentNumber),
    nameIdx: index('patients_name_idx').on(t.lastName, t.firstName),
    hcIdx: uniqueIndex('patients_hc_idx').on(t.hcNumber),
  }),
);
