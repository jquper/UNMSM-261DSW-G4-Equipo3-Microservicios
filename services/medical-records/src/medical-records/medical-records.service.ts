import { Injectable, NotFoundException, Inject } from '@nestjs/common';
import { eq, desc, and, count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { medicalRecords } from '../database/schema';
import * as schema from '../database/schema';
import { CreateMedicalRecordDto, UpdateMedicalRecordDto } from './dto/medical-record.dto';

@Injectable()
export class MedicalRecordsService {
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

    return rows.map((rec) => {
      const patient = patientById.get(rec.patientId);
      const doctor = doctorById.get(rec.doctorId);
      return {
        ...rec,
        patient: patient ? { id: patient.id, firstName: patient.firstName, lastName: patient.lastName } : null,
        doctor: doctor ? { id: doctor.id, cmp: doctor.cmp } : null,
      };
    });
  }

  async findAll(page = 1, limit = 20, patientId?: string) {
    const offset = (page - 1) * limit;
    const conditions = patientId ? [eq(medicalRecords.patientId, patientId)] : [];
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(medicalRecords)
        .where(where)
        .orderBy(desc(medicalRecords.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(medicalRecords).where(where),
    ]);

    const enriched = await this.enrichMany(data);
    return { data: enriched, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [record] = await this.db.select().from(medicalRecords).where(eq(medicalRecords.id, id)).limit(1);
    if (!record) throw new NotFoundException('Historia clínica no encontrada');
    return record;
  }

  async findByPatient(patientId: string) {
    const rows = await this.db
      .select()
      .from(medicalRecords)
      .where(eq(medicalRecords.patientId, patientId))
      .orderBy(desc(medicalRecords.createdAt));

    const uniqueDoctorIds = [...new Set(rows.map((r) => r.doctorId))];
    const doctorEntries = await Promise.all(
      uniqueDoctorIds.map(async (id) => [id, await this.getDoctor(id)] as const),
    );
    const doctorById = new Map(doctorEntries);

    return rows.map((rec) => {
      const doctor = doctorById.get(rec.doctorId);
      return {
        id: rec.id,
        diagnosis: rec.diagnosis,
        diagnosisCie10: rec.diagnosisCie10,
        treatment: rec.treatment,
        indications: rec.indications,
        followUpDate: rec.followUpDate,
        createdAt: rec.createdAt,
        doctor: doctor ? { id: doctor.id, cmp: doctor.cmp } : null,
      };
    });
  }

  async create(dto: CreateMedicalRecordDto) {
    const [patient, doctor] = await Promise.all([
      this.getPatient(dto.patientId),
      this.getDoctor(dto.doctorId),
    ]);
    if (!patient) throw new NotFoundException('Paciente no encontrado');
    if (!doctor) throw new NotFoundException('Médico no encontrado');

    const [record] = await this.db
      .insert(medicalRecords)
      .values(dto)
      .returning();
    return record;
  }

  async update(id: string, dto: UpdateMedicalRecordDto) {
    await this.findOne(id);
    const [updated] = await this.db
      .update(medicalRecords)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(medicalRecords.id, id))
      .returning();
    return updated;
  }
}
