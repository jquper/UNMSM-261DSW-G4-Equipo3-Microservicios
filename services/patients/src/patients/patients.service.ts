import { Injectable, ConflictException, NotFoundException, Inject } from '@nestjs/common';
import { eq, ilike, or, desc, and, count, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { patients } from '../database/schema';
import * as schema from '../database/schema';
import { CreatePatientDto, UpdatePatientDto } from './dto/patient.dto';

interface BillingAccount {
  balance: string;
}

@Injectable()
export class PatientsService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  async findAll(page = 1, limit = 20, search?: string) {
    const offset = (page - 1) * limit;
    const conditions: (SQL | undefined)[] = [];

    if (search) {
      conditions.push(
        or(
          ilike(patients.firstName, `%${search}%`),
          ilike(patients.lastName, `%${search}%`),
          ilike(patients.documentNumber, `%${search}%`),
          ilike(patients.phone, `%${search}%`),
        ),
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db.select().from(patients).where(where).orderBy(desc(patients.createdAt)).limit(limit).offset(offset),
      this.db.select({ total: count() }).from(patients).where(where),
    ]);

    return { data, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [patient] = await this.db.select().from(patients).where(eq(patients.id, id)).limit(1);
    if (!patient) throw new NotFoundException('Paciente no encontrado');
    return patient;
  }

  async findByDocument(documentType: string, documentNumber: string) {
    const [patient] = await this.db
      .select()
      .from(patients)
      .where(and(eq(patients.documentType, documentType as any), eq(patients.documentNumber, documentNumber)))
      .limit(1);
    return patient || null;
  }

  async create(dto: CreatePatientDto) {
    const existing = await this.findByDocument(dto.documentType, dto.documentNumber);
    if (existing) throw new ConflictException('Ya existe un paciente con ese documento');

    const [{ total }] = await this.db.select({ total: count() }).from(patients);
    const hcNumber = `HC-${String(Number(total) + 1).padStart(6, '0')}`;

    const [patient] = await this.db
      .insert(patients)
      .values({
        ...dto,
        hcNumber,
        documentType: dto.documentType as any,
        gender: dto.gender as any,
        bloodType: dto.bloodType as any,
      })
      .returning();

    // Ya no hay transacción atómica cross-servicio: se crea el paciente y luego
    // se le pide a billing-service que abra su cuenta (idempotente del lado de billing).
    await this.internalHttp.post('billing-service', '/api/billing/accounts', { patientId: patient.id });

    return patient;
  }

  async update(id: string, dto: UpdatePatientDto) {
    await this.findOne(id);

    const [updated] = await this.db
      .update(patients)
      .set({ ...dto, bloodType: dto.bloodType as any, updatedAt: new Date() })
      .where(eq(patients.id, id))
      .returning();

    return updated;
  }

  async getStats(id: string) {
    await this.findOne(id);

    const account = await this.internalHttp
      .get<BillingAccount>('billing-service', `/api/billing/account/${id}`)
      .catch(() => null);

    return {
      // TODO(Fase 3): reemplazar por conteos reales una vez existan
      // appointments-service y emergencies-service.
      appointments: 0,
      emergencies: 0,
      balance: account?.balance ?? '0',
    };
  }
}
