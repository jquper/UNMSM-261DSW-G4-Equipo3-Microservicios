import { Injectable, ConflictException, NotFoundException, Inject } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_TOKEN } from '@clinica-ms/database';
import { InternalHttpService } from '@clinica-ms/internal-http';
import { doctors } from '../database/schema';
import * as schema from '../database/schema';
import { CreateDoctorDto, UpdateDoctorDto, UpdateAvailabilityDto } from './dto/doctor.dto';

interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface Specialty {
  id: string;
  name: string;
  color?: string;
}

@Injectable()
export class DoctorsService {
  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: NodePgDatabase<typeof schema>,
    private readonly internalHttp: InternalHttpService,
  ) {}

  private getUserProfile(userId: string) {
    return this.internalHttp.get<UserProfile>('identity-service', `/api/identity/users/${userId}/public-profile`);
  }

  private getSpecialty(specialtyId: string) {
    return this.internalHttp.get<Specialty>('specialties-service', `/api/specialties/${specialtyId}`);
  }

  private async enrichMany(rows: (typeof doctors.$inferSelect)[]) {
    const uniqueSpecialtyIds = [...new Set(rows.map((r) => r.specialtyId))];
    const specialtyEntries = await Promise.all(
      uniqueSpecialtyIds.map(async (id) => [id, await this.getSpecialty(id)] as const),
    );
    const specialtyById = new Map(specialtyEntries);

    return Promise.all(
      rows.map(async (doctor) => ({
        ...doctor,
        user: await this.getUserProfile(doctor.userId),
        specialty: specialtyById.get(doctor.specialtyId),
      })),
    );
  }

  async findAll(specialtyId?: string, availabilityStatus?: string, isAvailable?: boolean) {
    const conditions: any[] = [eq(doctors.isActive, true)];
    if (specialtyId) conditions.push(eq(doctors.specialtyId, specialtyId));
    if (availabilityStatus) conditions.push(eq(doctors.availabilityStatus, availabilityStatus as any));
    if (isAvailable !== undefined) conditions.push(eq(doctors.isAvailable, isAvailable));

    const rows = await this.db
      .select()
      .from(doctors)
      .where(and(...conditions))
      .orderBy(doctors.cmp);

    return this.enrichMany(rows);
  }

  async findOne(id: string) {
    const [doctor] = await this.db.select().from(doctors).where(eq(doctors.id, id)).limit(1);
    if (!doctor) throw new NotFoundException('Médico no encontrado');

    const [user, specialty] = await Promise.all([
      this.getUserProfile(doctor.userId),
      this.getSpecialty(doctor.specialtyId),
    ]);

    return { ...doctor, user, specialty };
  }

  async findByUserId(userId: string) {
    const [doctor] = await this.db.select().from(doctors).where(eq(doctors.userId, userId)).limit(1);
    return doctor || null;
  }

  async create(dto: CreateDoctorDto) {
    const [existingCmp] = await this.db.select({ id: doctors.id }).from(doctors).where(eq(doctors.cmp, dto.cmp)).limit(1);
    if (existingCmp) throw new ConflictException('Ya existe un médico con ese CMP');

    // Validar que el usuario y la especialidad existan antes de crear el vínculo
    // (ya no hay FK de base de datos que lo garantice entre servicios distintos).
    await Promise.all([this.getUserProfile(dto.userId), this.getSpecialty(dto.specialtyId)]);

    const [doctor] = await this.db
      .insert(doctors)
      .values({
        userId: dto.userId,
        specialtyId: dto.specialtyId,
        cmp: dto.cmp,
        consultationFee: dto.consultationFee || '0',
        schedule: dto.schedule,
      })
      .returning();

    return doctor;
  }

  async update(id: string, dto: UpdateDoctorDto) {
    await this.findByIdOrThrow(id);
    const [updated] = await this.db
      .update(doctors)
      .set({ ...dto, updatedAt: new Date() })
      .where(eq(doctors.id, id))
      .returning();
    return updated;
  }

  async updateAvailability(id: string, dto: UpdateAvailabilityDto) {
    await this.findByIdOrThrow(id);

    const isAvailable = dto.isAvailable !== undefined ? dto.isAvailable : dto.availabilityStatus === 'available';

    const [updated] = await this.db
      .update(doctors)
      .set({ availabilityStatus: dto.availabilityStatus as any, isAvailable, updatedAt: new Date() })
      .where(eq(doctors.id, id))
      .returning();

    return updated;
  }

  private async findByIdOrThrow(id: string) {
    const [doctor] = await this.db.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, id)).limit(1);
    if (!doctor) throw new NotFoundException('Médico no encontrado');
    return doctor;
  }
}
