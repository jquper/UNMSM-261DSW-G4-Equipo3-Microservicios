import { Injectable, NotFoundException, ConflictException, Inject } from '@nestjs/common';
import { eq, desc, and, count, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { RequestUser } from '@clinica-ms/common';
import { appointments } from '../database/schema';
import * as schema from '../database/schema';
import { CreateAppointmentDto, UpdateAppointmentDto } from './dto/appointment.dto';

@Injectable()
export class AppointmentsService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  private getPatient(patientId: string) {
    return this.internalHttp.get<any>('patients-service', `/api/patients/${patientId}`).catch(() => null);
  }

  private getDoctor(doctorId: string) {
    return this.internalHttp.get<any>('doctors-service', `/api/doctors/${doctorId}`).catch(() => null);
  }

  private getSpecialty(specialtyId: string) {
    return this.internalHttp.get<any>('specialties-service', `/api/specialties/${specialtyId}`).catch(() => null);
  }

  private async enrichMany(rows: any[]) {
    const uniquePatientIds = [...new Set(rows.map((r) => r.patientId))];
    const patientEntries = await Promise.all(
      uniquePatientIds.map(async (id) => [id, await this.getPatient(id)] as const),
    );
    const patientById = new Map(patientEntries);

    const uniqueDoctorIds = [...new Set(rows.map((r) => r.doctorId))];
    const doctorEntries = await Promise.all(
      uniqueDoctorIds.map(async (id) => [id, await this.getDoctor(id)] as const),
    );
    const doctorById = new Map(doctorEntries);

    const uniqueSpecialtyIds = [...new Set(rows.map((r) => r.specialtyId))];
    const specialtyEntries = await Promise.all(
      uniqueSpecialtyIds.map(async (id) => [id, await this.getSpecialty(id)] as const),
    );
    const specialtyById = new Map(specialtyEntries);

    return rows.map((app) => {
      const patient = patientById.get(app.patientId);
      const doctor = doctorById.get(app.doctorId);
      const specialty = specialtyById.get(app.specialtyId);

      return {
        ...app,
        patient: patient
          ? {
              id: patient.id,
              firstName: patient.firstName,
              lastName: patient.lastName,
              documentNumber: patient.documentNumber,
            }
          : null,
        doctor: doctor ? { id: doctor.id, cmp: doctor.cmp } : null,
        specialty: specialty ? { id: specialty.id, name: specialty.name, color: specialty.color } : null,
      };
    });
  }

  async findAll(page = 1, limit = 20, filters?: { doctorId?: string; patientId?: string; date?: string; status?: string }) {
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];

    if (filters?.doctorId) conditions.push(eq(appointments.doctorId, filters.doctorId));
    if (filters?.patientId) conditions.push(eq(appointments.patientId, filters.patientId));
    if (filters?.status) conditions.push(eq(appointments.status, filters.status as any));
    if (filters?.date) conditions.push(eq(appointments.appointmentDate, filters.date));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(appointments)
        .where(where)
        .orderBy(desc(appointments.appointmentDate), desc(appointments.appointmentTime))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(appointments).where(where),
    ]);

    const enriched = await this.enrichMany(data);
    return { data: enriched, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [appointment] = await this.db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    return appointment;
  }

  async create(dto: CreateAppointmentDto, user: RequestUser) {
    // Validar doctor, paciente y especialidad existen
    const [patient, doctor, specialty] = await Promise.all([
      this.getPatient(dto.patientId),
      this.getDoctor(dto.doctorId),
      this.getSpecialty(dto.specialtyId),
    ]);

    if (!patient) throw new NotFoundException('Paciente no encontrado');
    if (!doctor) throw new NotFoundException('Médico no encontrado');
    if (!specialty) throw new NotFoundException('Especialidad no encontrada');

    const [conflict] = await this.db
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.doctorId, dto.doctorId),
          eq(appointments.appointmentDate, dto.appointmentDate),
          eq(appointments.appointmentTime, dto.appointmentTime),
          eq(appointments.status, 'scheduled'),
        ),
      )
      .limit(1);

    if (conflict) throw new ConflictException('El médico ya tiene una cita en ese horario');

    // Auto-crear billing account (idempotente)
    await this.internalHttp.post('billing-service', '/api/billing/accounts', { patientId: dto.patientId });

    const [appointment] = await this.db
      .insert(appointments)
      .values({ ...dto, status: 'scheduled', createdBy: user.id })
      .returning();

    // Crear la transacción de facturación
    await this.internalHttp.post(
      'billing-service',
      '/api/billing/transactions',
      {
        patientId: dto.patientId,
        type: 'charge',
        concept: 'cita',
        amount: dto.fee || '0',
        description: `Consulta médica - Cita ${appointment.id.substring(0, 8)}`,
        referenceType: 'appointment',
        referenceId: appointment.id,
      },
      {
        headers: {
          'x-user-id': user.id,
          'x-user-role': user.role,
          'x-user-email': user.email,
          'x-session-id': user.sessionId,
        },
      },
    );

    return appointment;
  }

  async update(id: string, dto: UpdateAppointmentDto) {
    await this.findOne(id);
    const [updated] = await this.db
      .update(appointments)
      .set({ ...dto, status: dto.status as any, updatedAt: new Date() })
      .where(eq(appointments.id, id))
      .returning();
    return updated;
  }

  async getDoctorSchedule(doctorId: string, date: string) {
    const list = await this.db
      .select()
      .from(appointments)
      .where(and(eq(appointments.doctorId, doctorId), eq(appointments.appointmentDate, date)))
      .orderBy(appointments.appointmentTime);

    const uniquePatientIds = [...new Set(list.map((r) => r.patientId))];
    const patientEntries = await Promise.all(
      uniquePatientIds.map(async (id) => [id, await this.getPatient(id)] as const),
    );
    const patientById = new Map(patientEntries);

    return list.map((app) => {
      const patient = patientById.get(app.patientId);
      return {
        id: app.id,
        appointmentTime: app.appointmentTime,
        durationMinutes: app.durationMinutes,
        status: app.status,
        patient: patient ? { firstName: patient.firstName, lastName: patient.lastName } : null,
      };
    });
  }
}
