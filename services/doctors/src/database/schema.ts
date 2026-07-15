import { pgTable, pgEnum, uuid, varchar, boolean, timestamp, decimal, jsonb, index, uniqueIndex } from 'drizzle-orm/pg-core';

// Única tabla propiedad de este servicio. `userId` y `specialtyId` referencian
// filas de `identity-service` y `specialties-service` respectivamente: viven
// en otras bases de datos, así que aquí son solo UUID sueltos (sin FK real
// entre bases — igual que `students.course_id` en el demo Java).

export const doctorAvailabilityEnum = pgEnum('doctor_availability', ['available', 'busy', 'off_duty']);

export const doctors = pgTable(
  'doctors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').notNull().unique(),
    specialtyId: uuid('specialty_id').notNull(),
    cmp: varchar('cmp', { length: 20 }).notNull().unique(),
    consultationFee: decimal('consultation_fee', { precision: 10, scale: 2 }).notNull().default('0'),
    schedule: jsonb('schedule'),
    isAvailable: boolean('is_available').notNull().default(true),
    availabilityStatus: doctorAvailabilityEnum('availability_status').notNull().default('available'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => ({
    cmpIdx: uniqueIndex('doctors_cmp_idx').on(t.cmp),
    specialtyIdx: index('doctors_specialty_idx').on(t.specialtyId),
    availabilityIdx: index('doctors_availability_idx').on(t.availabilityStatus),
  }),
);
