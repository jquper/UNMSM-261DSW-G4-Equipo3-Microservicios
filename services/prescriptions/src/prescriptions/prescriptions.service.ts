import { Injectable, NotFoundException, Inject } from '@nestjs/common';
import { eq, desc, and, count, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { prescriptions, prescriptionItems } from '../database/schema';
import * as schema from '../database/schema';
import { CreatePrescriptionDto } from './dto/prescription.dto';

@Injectable()
export class PrescriptionsService {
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

  private getMedicalRecord(medicalRecordId: string) {
    return this.internalHttp.get<any>('medical-records-service', `/api/medical-records/${medicalRecordId}`).catch(() => null);
  }

  async findAll(page = 1, limit = 20, filters?: { patientId?: string; status?: string }) {
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];
    if (filters?.patientId) conditions.push(eq(prescriptions.patientId, filters.patientId));
    if (filters?.status) conditions.push(eq(prescriptions.status, filters.status as any));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(prescriptions)
        .where(where)
        .orderBy(desc(prescriptions.prescriptionDate))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(prescriptions).where(where),
    ]);

    const enriched = await Promise.all(
      data.map(async (pres) => {
        const patient = await this.getPatient(pres.patientId);
        const doctor = await this.getDoctor(pres.doctorId);
        const items = await this.db.select().from(prescriptionItems).where(eq(prescriptionItems.prescriptionId, pres.id));
        return {
          ...pres,
          patient: patient ? { id: patient.id, firstName: patient.firstName, lastName: patient.lastName } : null,
          doctor: doctor ? { id: doctor.id, cmp: doctor.cmp } : null,
          items,
        };
      }),
    );

    return { data: enriched, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [prescription] = await this.db.select().from(prescriptions).where(eq(prescriptions.id, id)).limit(1);
    if (!prescription) throw new NotFoundException('Receta médica no encontrada');

    const items = await this.db.select().from(prescriptionItems).where(eq(prescriptionItems.prescriptionId, id));

    const patient = await this.getPatient(prescription.patientId);
    const doctor = await this.getDoctor(prescription.doctorId);

    return {
      ...prescription,
      patient: patient ? { id: patient.id, firstName: patient.firstName, lastName: patient.lastName } : null,
      doctor: doctor ? { id: doctor.id, cmp: doctor.cmp } : null,
      items,
    };
  }

  async findByPatient(patientId: string) {
    const data = await this.db
      .select()
      .from(prescriptions)
      .where(eq(prescriptions.patientId, patientId))
      .orderBy(desc(prescriptions.prescriptionDate));

    return Promise.all(
      data.map(async (pres) => {
        const doctor = await this.getDoctor(pres.doctorId);
        const items = await this.db.select().from(prescriptionItems).where(eq(prescriptionItems.prescriptionId, pres.id));
        return {
          id: pres.id,
          prescriptionDate: pres.prescriptionDate,
          status: pres.status,
          notes: pres.notes,
          doctor: doctor ? { id: doctor.id, cmp: doctor.cmp } : null,
          items,
        };
      }),
    );
  }

  async create(dto: CreatePrescriptionDto) {
    const [patient, doctor, medicalRecord] = await Promise.all([
      this.getPatient(dto.patientId),
      this.getDoctor(dto.doctorId),
      this.getMedicalRecord(dto.medicalRecordId),
    ]);

    if (!patient) throw new NotFoundException('Paciente no encontrado');
    if (!doctor) throw new NotFoundException('Médico no encontrado');
    if (!medicalRecord) throw new NotFoundException('Historial clínico no encontrado');

    const [prescription] = await this.db
      .insert(prescriptions)
      .values({
        medicalRecordId: dto.medicalRecordId,
        patientId: dto.patientId,
        doctorId: dto.doctorId,
        prescriptionDate: dto.prescriptionDate,
        notes: dto.notes,
        status: 'active',
      })
      .returning();

    await Promise.all(
      dto.items.map((item) =>
        this.db.insert(prescriptionItems).values({
          prescriptionId: prescription.id,
          medication: item.medication,
          genericName: item.genericName,
          presentation: item.presentation,
          dose: item.dose,
          frequency: item.frequency,
          duration: item.duration,
          quantity: item.quantity,
          route: item.route,
          instructions: item.instructions,
        }),
      ),
    );

    return this.findOne(prescription.id);
  }

  async updateStatus(id: string, status: string) {
    await this.findOne(id);
    const [updated] = await this.db
      .update(prescriptions)
      .set({ status: status as any, updatedAt: new Date() })
      .where(eq(prescriptions.id, id))
      .returning();
    return updated;
  }
}
