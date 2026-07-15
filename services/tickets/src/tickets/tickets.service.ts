import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { eq, desc, and, gte, lte, count, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { tickets } from '../database/schema';
import * as schema from '../database/schema';
import { CreateTicketDto, UpdateTicketStatusDto } from './dto/ticket.dto';

@Injectable()
export class TicketsService {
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

    return rows.map((ticket) => {
      const patient = patientById.get(ticket.patientId);
      return {
        ...ticket,
        patient: patient
          ? {
              id: patient.id,
              firstName: patient.firstName,
              lastName: patient.lastName,
              documentNumber: patient.documentNumber,
            }
          : null,
      };
    });
  }

  async findAll(page = 1, limit = 50, filters?: { status?: string; type?: string; date?: string }) {
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];

    if (filters?.status) conditions.push(eq(tickets.status, filters.status as any));
    if (filters?.type) conditions.push(eq(tickets.type, filters.type as any));
    if (filters?.date) {
      const start = new Date(filters.date);
      const end = new Date(filters.date);
      end.setDate(end.getDate() + 1);
      conditions.push(gte(tickets.createdAt, start));
      conditions.push(lte(tickets.createdAt, end));
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(tickets)
        .where(where)
        .orderBy(desc(tickets.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(tickets).where(where),
    ]);

    const enriched = await this.enrichMany(data);
    return { data: enriched, total: Number(total), page, limit };
  }

  async findOne(id: string) {
    const [ticket] = await this.db.select().from(tickets).where(eq(tickets.id, id)).limit(1);
    if (!ticket) throw new NotFoundException('Ticket no encontrado');
    const patient = await this.getPatient(ticket.patientId);
    return {
      ...ticket,
      patient: patient
        ? {
            id: patient.id,
            firstName: patient.firstName,
            lastName: patient.lastName,
            documentNumber: patient.documentNumber,
            documentType: patient.documentType,
            phone: patient.phone,
            birthDate: patient.birthDate,
          }
        : null,
    };
  }

  async create(dto: CreateTicketDto, createdBy: string) {
    // Validar paciente existe
    const patient = await this.getPatient(dto.patientId);
    if (!patient) throw new NotFoundException('Paciente no encontrado');

    const ticketNumber = await this.generateTicketNumber(dto.type);

    const [ticket] = await this.db
      .insert(tickets)
      .values({
        ticketNumber,
        patientId: dto.patientId,
        type: dto.type as any,
        priority: (dto.priority as any) || 'normal',
        triageNotes: dto.triageNotes,
        module: dto.module,
        createdBy,
      })
      .returning();

    return this.findOne(ticket.id);
  }

  async updateStatus(id: string, dto: UpdateTicketStatusDto, userId: string) {
    const ticket = await this.findOne(id);

    const validTransitions: Record<string, string[]> = {
      waiting: ['called', 'cancelled', 'no_show'],
      called: ['in_attention', 'waiting', 'no_show'],
      in_attention: ['finished', 'waiting'],
      finished: [],
      cancelled: [],
      no_show: [],
    };

    if (!validTransitions[ticket.status]?.includes(dto.status)) {
      throw new BadRequestException(`No se puede cambiar de ${ticket.status} a ${dto.status}`);
    }

    const updates: any = { status: dto.status };
    if (dto.status === 'called') {
      updates.calledAt = new Date();
      updates.calledBy = userId;
    }
    if (dto.status === 'in_attention') updates.attendedAt = new Date();
    if (dto.status === 'finished') updates.finishedAt = new Date();

    await this.db.update(tickets).set(updates).where(eq(tickets.id, id));
    return this.findOne(id);
  }

  async getTodayStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const result = await this.db
      .select({
        status: tickets.status,
        type: tickets.type,
        total: count(),
      })
      .from(tickets)
      .where(and(gte(tickets.createdAt, today), lte(tickets.createdAt, tomorrow)))
      .groupBy(tickets.status, tickets.type);

    return result;
  }

  private async generateTicketNumber(type: string): Promise<string> {
    const prefix = type === 'emergency' ? 'E' : 'C';
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const [result] = await this.db
      .select({ total: count() })
      .from(tickets)
      .where(
        and(
          eq(tickets.type, type as any),
          gte(tickets.createdAt, new Date(new Date().setHours(0, 0, 0, 0))),
        ),
      );

    const seq = String(Number(result?.total ?? 0) + 1).padStart(3, '0');
    return `${prefix}-${today}-${seq}`;
  }
}
