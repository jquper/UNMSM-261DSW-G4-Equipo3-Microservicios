import { Injectable, NotFoundException, Inject } from '@nestjs/common';
import { eq, desc, and, count, gte, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { RequestUser } from '@clinica-ms/common';
import { emergencies } from '../database/schema';
import * as schema from '../database/schema';
import { CreateEmergencyDto, UpdateEmergencyDto } from './dto/emergency.dto';

const TRIAGE_PRIORITY: Record<number, string> = {
  1: 'immediate',
  2: 'very_urgent',
  3: 'urgent',
  4: 'normal',
  5: 'non_urgent',
};

const EMERGENCY_FEE = '80.00';

@Injectable()
export class EmergenciesService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  private getPatient(patientId: string) {
    return this.internalHttp.get<any>('patients-service', `/api/patients/${patientId}`).catch(() => null);
  }

  private async enrichMany(rows: any[]) {
    const uniquePatientIds = [...new Set(rows.map((r) => r.patientId))];
    const patientEntries = await Promise.all(
      uniquePatientIds.map(async (id) => [id, await this.getPatient(id)] as const),
    );
    const patientById = new Map(patientEntries);

    return rows.map((em) => {
      const patient = patientById.get(em.patientId);
      return {
        ...em,
        patient: patient
          ? {
              id: patient.id,
              firstName: patient.firstName,
              lastName: patient.lastName,
              birthDate: patient.birthDate,
              bloodType: patient.bloodType,
            }
          : null,
      };
    });
  }

  async findAll(page = 1, limit = 20, filters?: { status?: string }) {
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];
    if (filters?.status) conditions.push(eq(emergencies.status, filters.status as any));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(emergencies)
        .where(where)
        .orderBy(emergencies.triageLevel, desc(emergencies.arrivalTime))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(emergencies).where(where),
    ]);

    const enriched = await this.enrichMany(data);
    return { data: enriched, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [emergency] = await this.db.select().from(emergencies).where(eq(emergencies.id, id)).limit(1);
    if (!emergency) throw new NotFoundException('Emergencia no encontrada');
    return emergency;
  }

  async create(dto: CreateEmergencyDto, user: RequestUser) {
    const patient = await this.getPatient(dto.patientId);
    if (!patient) throw new NotFoundException('Paciente no encontrado');

    let ticketId: string;

    if (dto.ticketId) {
      ticketId = dto.ticketId;
    } else {
      const ticket = await this.internalHttp.post<any>(
        'tickets-service',
        '/api/tickets',
        {
          patientId: dto.patientId,
          type: 'emergency',
          priority: TRIAGE_PRIORITY[dto.triageLevel] ?? 'urgent',
          triageNotes: dto.chiefComplaint,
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
      ticketId = ticket.id;
    }

    const [emergency] = await this.db
      .insert(emergencies)
      .values({
        patientId: dto.patientId,
        ticketId,
        doctorId: dto.doctorId,
        triageLevel: dto.triageLevel,
        chiefComplaint: dto.chiefComplaint,
        vitalSigns: dto.vitalSigns,
        bed: dto.bed,
        status: 'active',
      })
      .returning();

    // Auto-crear cuenta de cobro en billing y emitir cargo
    await this.internalHttp.post('billing-service', '/api/billing/accounts', { patientId: dto.patientId });
    await this.createEmergencyDebt(dto.patientId, emergency.id, user);

    return emergency;
  }

  async update(id: string, dto: UpdateEmergencyDto) {
    await this.findOne(id);

    const updates: any = { ...dto, status: dto.status as any, updatedAt: new Date() };
    if (dto.status === 'discharged' || dto.status === 'transferred' || dto.status === 'deceased') {
      updates.dischargeTime = new Date();
    }

    const [updated] = await this.db
      .update(emergencies)
      .set(updates)
      .where(eq(emergencies.id, id))
      .returning();

    return updated;
  }

  async getActiveCount() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [result] = await this.db
      .select({ total: count() })
      .from(emergencies)
      .where(and(eq(emergencies.status, 'active'), gte(emergencies.arrivalTime, today)));
    return { active: Number(result?.total ?? 0) };
  }

  private async createEmergencyDebt(patientId: string, emergencyId: string, user: RequestUser) {
    await this.internalHttp.post(
      'billing-service',
      '/api/billing/transactions',
      {
        patientId,
        type: 'charge',
        concept: 'emergencia',
        amount: EMERGENCY_FEE,
        description: 'Atención de emergencia',
        referenceType: 'emergency',
        referenceId: emergencyId,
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
  }
}
