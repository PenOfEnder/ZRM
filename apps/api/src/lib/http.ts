import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { and, eq, gt } from 'drizzle-orm';
import { z, type ZodType } from 'zod';
import { db } from '../db/index.js';
import { administrators, auditLogs, campuses, roles, sessions, students, teachers, users } from '../db/schema.js';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = status === 401
      ? 'UNAUTHORIZED'
      : status === 403
        ? 'FORBIDDEN'
        : status === 404
          ? 'NOT_FOUND'
          : status === 409
            ? 'CONFLICT'
            : 'VALIDATION_ERROR',
    public details: unknown[] = []
  ) {
    super(message);
  }
}

export function parse<T>(schema: ZodType<T>, value: unknown, errorStatus = 422): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ApiError(
      errorStatus,
      result.error.issues.map(i => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`).join('; '),
      'VALIDATION_ERROR',
      result.error.issues
    );
  }
  return result.data;
}

export const uuid = z.uuid();
export type AuthUser = Pick<typeof users.$inferSelect, 'id' | 'name' | 'email' | 'role' | 'active' | 'phone'>;

export function clientIp(request?: FastifyRequest | null): string | null {
  if (!request) return '127.0.0.1';
  const forwarded = request.headers['x-forwarded-for'];
  const raw = (typeof forwarded === 'string' ? forwarded.split(',')[0] : request.ip) || '127.0.0.1';
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F:.]+$/.test(trimmed)) return trimmed;
  return '127.0.0.1';
}

export function extractSessionToken(request: FastifyRequest): string | null {
  const cookieToken = request.cookies?.zrm_session;
  if (cookieToken && /^[a-f0-9]{64}$/.test(cookieToken)) return cookieToken;
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (/^[a-f0-9]{64}$/.test(bearer)) return bearer;
  }
  return null;
}

export async function currentUser(request: FastifyRequest): Promise<AuthUser | null> {
  const token = extractSessionToken(request);
  if (!token) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      phone: users.phone,
      sessionActive: sessions.active
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), eq(sessions.active, true), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.active && rows[0]?.sessionActive ? {
    id: rows[0].id,
    name: rows[0].name,
    email: rows[0].email,
    role: rows[0].role,
    active: rows[0].active,
    phone: rows[0].phone
  } : null;
}

export async function requireUser(request: FastifyRequest, allowedRoles?: AuthUser['role'][]): Promise<AuthUser> {
  const user = await currentUser(request);
  if (!user) throw new ApiError(401, 'Inicia sesión para continuar.');
  if (allowedRoles && !allowedRoles.includes(user.role)) throw new ApiError(403, 'No tienes permiso para esta acción.');
  return user;
}

export function inferAuditActionType(action: string): 'INSERT' | 'UPDATE' | 'DELETE' {
  const lower = action.toLowerCase();
  if (lower.includes('create') || lower.includes('enroll') || lower.includes('insert')) return 'INSERT';
  if (lower.includes('delete') || lower.includes('remove') || lower.includes('revoke')) return 'DELETE';
  return 'UPDATE';
}

type DbExecutor = Pick<typeof db, 'insert' | 'select' | 'update' | 'delete'>;

export async function recordAudit(
  tx: DbExecutor,
  params: {
    actorId: string | null;
    action: string;
    actionType?: 'INSERT' | 'UPDATE' | 'DELETE';
    entityType: string;
    entityId?: string | null;
    before?: unknown;
    after?: unknown;
    request?: FastifyRequest | null;
    sourceIp?: string | null;
  }
) {
  await tx.insert(auditLogs).values({
    actorId: params.actorId,
    action: params.action,
    actionType: params.actionType ?? inferAuditActionType(params.action),
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    before: params.before ?? null,
    after: params.after ?? null,
    sourceIp: params.sourceIp ?? clientIp(params.request)
  });
}

export async function logChange(
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  before?: unknown,
  after?: unknown,
  request?: FastifyRequest
) {
  await recordAudit(db, { actorId, action, entityType, entityId, before, after, request });
}

export function splitFullName(fullName: string): { firstName: string; lastName: string; secondLastName: string | null } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: 'Institucional', secondLastName: null };
  if (parts.length === 2) return { firstName: parts[0], lastName: parts[1], secondLastName: null };
  return {
    firstName: parts.slice(0, -2).join(' '),
    lastName: parts[parts.length - 2],
    secondLastName: parts[parts.length - 1]
  };
}

export async function ensureRoleAndProfile(
  tx: DbExecutor,
  user: { id: string; role: 'admin' | 'teacher' | 'student' },
  profile: {
    campusId?: string | null;
    enrollmentNumber?: string | null;
    birthDate?: string | null;
    academicStatus?: 'enrolled' | 'graduated' | 'temporary_leave' | 'withdrawn';
    guardianName?: string | null;
    guardianPhone?: string | null;
    employeeNumber?: string | null;
    specialty?: string | null;
    title?: string | null;
  } = {}
) {
  const roleNames: Record<'admin' | 'teacher' | 'student', { name: string; description: string }> = {
    admin: { name: 'Administrador', description: 'Gestión de matrícula, publicaciones y auditoría' },
    teacher: { name: 'Docente', description: 'Captura de calificaciones y gestión de grupos' },
    student: { name: 'Estudiante', description: 'Consulta de Kárdex e interacción con publicaciones' }
  };

  let [roleRow] = await tx.select().from(roles).where(eq(roles.code, user.role)).limit(1);
  if (!roleRow) {
    [roleRow] = await tx
      .insert(roles)
      .values({ code: user.role, name: roleNames[user.role].name, description: roleNames[user.role].description })
      .onConflictDoNothing()
      .returning();
    if (!roleRow) {
      [roleRow] = await tx.select().from(roles).where(eq(roles.code, user.role)).limit(1);
    }
  }

  let campusId = profile.campusId ?? null;
  if (!campusId) {
    const [defaultCampus] = await tx.select({ id: campuses.id }).from(campuses).limit(1);
    campusId = defaultCampus?.id ?? null;
  }

  if (roleRow) {
    await tx.update(users).set({ roleId: roleRow.id }).where(eq(users.id, user.id));
  }

  const shortSuffix = user.id.replace(/-/g, '').slice(0, 6).toUpperCase();

  if (user.role === 'student') {
    const enrollmentNumber = (profile.enrollmentNumber?.trim() || `ZRM-26-${shortSuffix}`).toUpperCase();
    await tx
      .insert(students)
      .values({
        userId: user.id,
        enrollmentNumber,
        campusId,
        birthDate: profile.birthDate || null,
        academicStatus: profile.academicStatus ?? 'enrolled',
        guardianName: profile.guardianName || null,
        guardianPhone: profile.guardianPhone || null
      })
      .onConflictDoUpdate({
        target: students.userId,
        set: {
          ...(profile.enrollmentNumber ? { enrollmentNumber } : {}),
          ...(campusId ? { campusId } : {}),
          ...(profile.birthDate !== undefined ? { birthDate: profile.birthDate || null } : {}),
          ...(profile.academicStatus ? { academicStatus: profile.academicStatus } : {}),
          ...(profile.guardianName !== undefined ? { guardianName: profile.guardianName || null } : {}),
          ...(profile.guardianPhone !== undefined ? { guardianPhone: profile.guardianPhone || null } : {})
        }
      });
  } else if (user.role === 'teacher') {
    const employeeNumber = (profile.employeeNumber?.trim() || `EMP-26-${shortSuffix}`).toUpperCase();
    await tx
      .insert(teachers)
      .values({
        userId: user.id,
        employeeNumber,
        campusId,
        specialty: profile.specialty?.trim() || 'Inglés e Informática'
      })
      .onConflictDoUpdate({
        target: teachers.userId,
        set: {
          ...(profile.employeeNumber ? { employeeNumber } : {}),
          ...(campusId ? { campusId } : {}),
          ...(profile.specialty ? { specialty: profile.specialty.trim() } : {})
        }
      });
  } else if (user.role === 'admin') {
    await tx
      .insert(administrators)
      .values({
        userId: user.id,
        title: profile.title?.trim() || 'Coordinación de Control Escolar',
        campusId
      })
      .onConflictDoUpdate({
        target: administrators.userId,
        set: {
          ...(profile.title ? { title: profile.title.trim() } : {}),
          ...(campusId ? { campusId } : {})
        }
      });
  }
}

export function slugify(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
