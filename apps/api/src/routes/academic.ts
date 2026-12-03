import argon2 from 'argon2';
import { and, asc, count, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../db/index.js';
import {
  academicPeriods,
  administrators,
  auditLogs,
  campuses,
  courses,
  enrollments,
  evaluationItems,
  grades,
  groups,
  programs,
  roles,
  sessions,
  students,
  teachers,
  users,
  type GradingItem
} from '../db/schema.js';
import { average, evaluateProgress, round2 } from '../lib/grading.js';
import {
  ApiError,
  ensureRoleAndProfile,
  parse,
  recordAudit,
  requireUser,
  splitFullName,
  uuid
} from '../lib/http.js';

const idParam = z.object({ id: uuid });
const gradingItemSchema = z.object({
  id: uuid.optional(),
  key: z.string().regex(/^[a-z0-9_-]{1,40}$/),
  label: z.string().min(2).max(80),
  weight: z.number().min(0.01).max(100)
});

const gradingSchema = z.array(gradingItemSchema).min(1).max(12).superRefine((items, ctx) => {
  const total = round2(items.reduce((sum, item) => sum + Number(item.weight), 0));
  if (total > 100) {
    ctx.addIssue({ code: 'custom', message: `La suma de ponderaciones (${total} %) no puede exceder 100 %.` });
  }
  if (new Set(items.map(item => item.key)).size !== items.length) {
    ctx.addIssue({ code: 'custom', message: 'Las claves de evaluación deben ser únicas.' });
  }
});

const strictScoreSchema = z.number().min(0).max(10).refine(
  val => Math.abs(Math.round(val * 100) - val * 100) <= 1e-6,
  { message: 'La calificación debe tener máximo 2 decimales entre 0.00 y 10.00.' }
);

async function editableGroup(groupId: string, user: Awaited<ReturnType<typeof requireUser>>) {
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
  if (!group) throw new ApiError(404, 'Grupo no encontrado.');
  if (user.role !== 'admin' && (user.role !== 'teacher' || group.teacherId !== user.id)) {
    throw new ApiError(403, 'No puedes modificar este grupo.');
  }
  return group;
}

async function requireOpenGroup(group: typeof groups.$inferSelect) {
  const [period] = await db
    .select({ status: academicPeriods.status })
    .from(academicPeriods)
    .where(eq(academicPeriods.id, group.periodId))
    .limit(1);
  if (!period || period.status === 'closed') {
    throw new ApiError(409, 'El periodo está cerrado. Solicita su reapertura a administración.');
  }
  return period;
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function syncGroupEvaluationItems(tx: DbTx, groupId: string, items: GradingItem[]) {
  const existing = await tx
    .select()
    .from(evaluationItems)
    .where(eq(evaluationItems.groupId, groupId))
    .orderBy(asc(evaluationItems.sortOrder));
  const incomingKeys = new Set(items.map(item => item.key));
  for (const row of existing) {
    if (!incomingKeys.has(row.key)) {
      await tx.delete(evaluationItems).where(eq(evaluationItems.id, row.id));
    }
  }
  const synced: GradingItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const [upserted] = await tx
      .insert(evaluationItems)
      .values({
        groupId,
        key: item.key,
        name: item.label,
        weight: Number(item.weight).toFixed(2),
        sortOrder: i
      })
      .onConflictDoUpdate({
        target: [evaluationItems.groupId, evaluationItems.key],
        set: {
          name: item.label,
          weight: Number(item.weight).toFixed(2),
          sortOrder: i
        }
      })
      .returning();
    synced.push({
      id: upserted.id,
      key: upserted.key,
      label: upserted.name,
      weight: Number(upserted.weight)
    });
  }
  await tx.update(groups).set({ gradingItems: synced }).where(eq(groups.id, groupId));
  return synced;
}

export async function academicRoutes(app: FastifyInstance) {
  // Overview KPIs
  const handleOverview = async (request: FastifyRequest) => {
    await requireUser(request, ['admin']);
    const [[studentCount], [teacherCount], [groupCount], [courseCount], [campusCount]] = await Promise.all([
      db.select({ value: count() }).from(users).where(eq(users.role, 'student')),
      db.select({ value: count() }).from(users).where(eq(users.role, 'teacher')),
      db.select({ value: count() }).from(groups),
      db.select({ value: count() }).from(courses),
      db.select({ value: count() }).from(campuses)
    ]);
    const payload = {
      students: studentCount.value,
      teachers: teacherCount.value,
      groups: groupCount.value,
      courses: courseCount.value,
      campuses: campusCount.value
    };
    return { ok: true, ...payload, data: payload, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/admin/overview', handleOverview);
  app.get('/api/v1/admin/overview', handleOverview);

  // Roles catalog
  app.get('/api/roles', async () => {
    const rows = await db.select().from(roles).orderBy(roles.name);
    return { ok: true, roles: rows, data: { roles: rows }, meta: { timestamp: new Date().toISOString() } };
  });

  // Users + 1:1 Specializations
  const handleListUsers = async (request: FastifyRequest) => {
    await requireUser(request, ['admin']);
    const query = parse(
      z.object({
        role: z.enum(['admin', 'teacher', 'student']).optional(),
        campusId: uuid.optional()
      }),
      request.query
    );
    const baseUsers = await db
      .select({
        id: users.id,
        name: users.name,
        firstName: users.firstName,
        lastName: users.lastName,
        secondLastName: users.secondLastName,
        email: users.email,
        phone: users.phone,
        role: users.role,
        active: users.active,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt
      })
      .from(users)
      .where(query.role ? eq(users.role, query.role) : undefined)
      .orderBy(users.name);

    const [studentRows, teacherRows, adminRows, campusRows] = await Promise.all([
      db.select().from(students),
      db.select().from(teachers),
      db.select().from(administrators),
      db.select().from(campuses)
    ]);

    const studentMap = new Map(studentRows.map(s => [s.userId, s]));
    const teacherMap = new Map(teacherRows.map(t => [t.userId, t]));
    const adminMap = new Map(adminRows.map(a => [a.userId, a]));
    const campusMap = new Map(campusRows.map(c => [c.id, c]));

    const enriched = baseUsers
      .map(u => {
        const st = studentMap.get(u.id);
        const tc = teacherMap.get(u.id);
        const ad = adminMap.get(u.id);
        const campusId = st?.campusId ?? tc?.campusId ?? ad?.campusId ?? null;
        const campus = campusId ? campusMap.get(campusId) : null;
        return {
          ...u,
          campusId,
          campusName: campus?.name ?? null,
          enrollmentNumber: st?.enrollmentNumber ?? null,
          academicStatus: st?.academicStatus ?? null,
          birthDate: st?.birthDate ?? null,
          guardianName: st?.guardianName ?? null,
          guardianPhone: st?.guardianPhone ?? null,
          employeeNumber: tc?.employeeNumber ?? null,
          specialty: tc?.specialty ?? null,
          hireDate: tc?.hireDate ?? null,
          title: ad?.title ?? null
        };
      })
      .filter(u => !query.campusId || u.campusId === query.campusId);

    return { ok: true, users: enriched, data: { users: enriched }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/users', handleListUsers);
  app.get('/api/v1/admin/usuarios', handleListUsers);

  const handleCreateUser = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin']);
    const input = parse(
      z.object({
        name: z.string().min(2).max(160),
        firstName: z.string().max(80).optional(),
        lastName: z.string().max(80).optional(),
        secondLastName: z.string().max(80).nullable().optional(),
        email: z.email().max(254),
        phone: z.string().max(25).nullable().optional(),
        password: z.string().min(12).max(200),
        role: z.enum(['admin', 'teacher', 'student']),
        campusId: uuid.nullable().optional(),
        enrollmentNumber: z.string().max(30).nullable().optional(),
        birthDate: z.iso.date().nullable().optional(),
        academicStatus: z.enum(['enrolled', 'graduated', 'temporary_leave', 'withdrawn']).optional(),
        guardianName: z.string().max(150).nullable().optional(),
        guardianPhone: z.string().max(25).nullable().optional(),
        employeeNumber: z.string().max(30).nullable().optional(),
        specialty: z.string().max(120).nullable().optional(),
        title: z.string().max(80).nullable().optional()
      }),
      request.body
    );

    const email = input.email.toLowerCase().trim();
    const [duplicate] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (duplicate) throw new ApiError(409, 'Ya existe una cuenta con ese correo.');

    if (input.role === 'student' && input.enrollmentNumber) {
      const [dupMat] = await db
        .select({ userId: students.userId })
        .from(students)
        .where(eq(students.enrollmentNumber, input.enrollmentNumber.trim().toUpperCase()))
        .limit(1);
      if (dupMat) throw new ApiError(409, 'Esa matrícula ya está registrada.');
    }
    if (input.role === 'teacher' && input.employeeNumber) {
      const [dupEmp] = await db
        .select({ userId: teachers.userId })
        .from(teachers)
        .where(eq(teachers.employeeNumber, input.employeeNumber.trim().toUpperCase()))
        .limit(1);
      if (dupEmp) throw new ApiError(409, 'Ese número de empleado ya está registrado.');
    }

    const parts = splitFullName(input.name);
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

    const created = await db.transaction(async tx => {
      const [user] = await tx
        .insert(users)
        .values({
          name: input.name.trim(),
          firstName: input.firstName?.trim() || parts.firstName,
          lastName: input.lastName?.trim() || parts.lastName,
          secondLastName: input.secondLastName !== undefined ? input.secondLastName : parts.secondLastName,
          email,
          phone: input.phone?.trim() || null,
          passwordHash,
          role: input.role
        })
        .returning({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          role: users.role,
          active: users.active
        });

      await ensureRoleAndProfile(tx, user, {
        campusId: input.campusId,
        enrollmentNumber: input.enrollmentNumber,
        birthDate: input.birthDate,
        academicStatus: input.academicStatus,
        guardianName: input.guardianName,
        guardianPhone: input.guardianPhone,
        employeeNumber: input.employeeNumber,
        specialty: input.specialty,
        title: input.title
      });

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'user',
        entityId: user.id,
        after: { ...user, campusId: input.campusId ?? null },
        request
      });

      return user;
    });

    return { ok: true, user: created, data: { user: created }, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/users', handleCreateUser);
  app.post('/api/v1/admin/usuarios', handleCreateUser);

  const handleUpdateUser = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(idParam, request.params);
    const input = parse(
      z
        .object({
          name: z.string().min(2).max(160).optional(),
          phone: z.string().max(25).nullable().optional(),
          active: z.boolean().optional(),
          password: z.string().min(12).max(200).optional(),
          campusId: uuid.nullable().optional(),
          enrollmentNumber: z.string().max(30).nullable().optional(),
          academicStatus: z.enum(['enrolled', 'graduated', 'temporary_leave', 'withdrawn']).optional(),
          guardianName: z.string().max(150).nullable().optional(),
          guardianPhone: z.string().max(25).nullable().optional(),
          employeeNumber: z.string().max(30).nullable().optional(),
          specialty: z.string().max(120).nullable().optional(),
          title: z.string().max(80).nullable().optional()
        })
        .refine(x => Object.keys(x).length > 0),
      request.body
    );

    if (id === actor.id && input.active === false) {
      throw new ApiError(422, 'No puedes desactivar tu propia cuenta.');
    }

    const updated = await db.transaction(async tx => {
      const [before] = await tx
        .select({ id: users.id, name: users.name, role: users.role, active: users.active, phone: users.phone })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);
      if (!before) throw new ApiError(404, 'Usuario no encontrado.');

      const parts = input.name ? splitFullName(input.name) : null;
      const [row] = await tx
        .update(users)
        .set({
          ...(input.name ? { name: input.name.trim(), firstName: parts!.firstName, lastName: parts!.lastName, secondLastName: parts!.secondLastName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
          ...(input.password ? { passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }) } : {}),
          updatedAt: new Date()
        })
        .where(eq(users.id, id))
        .returning({ id: users.id, name: users.name, role: users.role, active: users.active, phone: users.phone });

      await ensureRoleAndProfile(tx, { id: row.id, role: row.role }, {
        campusId: input.campusId,
        enrollmentNumber: input.enrollmentNumber,
        academicStatus: input.academicStatus,
        guardianName: input.guardianName,
        guardianPhone: input.guardianPhone,
        employeeNumber: input.employeeNumber,
        specialty: input.specialty,
        title: input.title
      });

      if (input.active === false || input.password) {
        await tx.update(sessions).set({ active: false }).where(eq(sessions.userId, id));
      }

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'update',
        actionType: 'UPDATE',
        entityType: 'user',
        entityId: id,
        before,
        after: row,
        request
      });
      return row;
    });

    return { ok: true, user: updated, data: { user: updated }, meta: { timestamp: new Date().toISOString() } };
  };
  app.patch('/api/users/:id', handleUpdateUser);
  app.patch('/api/v1/admin/usuarios/:id', handleUpdateUser);

  // Campuses / Sedes
  app.get('/api/campuses', async () => {
    const rows = await db.select().from(campuses).orderBy(campuses.name);
    return { ok: true, campuses: rows, data: { campuses: rows }, meta: { timestamp: new Date().toISOString() } };
  });
  app.post('/api/campuses', async request => {
    const actor = await requireUser(request, ['admin']);
    const input = parse(
      z.object({
        name: z.string().min(2).max(100),
        city: z.string().min(2).max(100),
        address: z.string().max(200).optional()
      }),
      request.body
    );
    const campus = await db.transaction(async tx => {
      const [created] = await tx
        .insert(campuses)
        .values({ name: input.name, city: input.city, address: input.address || 'Por definir' })
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'campus',
        entityId: created.id,
        after: created,
        request
      });
      return created;
    });
    return { ok: true, campus, data: { campus }, meta: { timestamp: new Date().toISOString() } };
  });

  // Programs
  app.get('/api/programs', async () => {
    const rows = await db.select().from(programs).where(eq(programs.active, true)).orderBy(programs.name);
    return { ok: true, programs: rows, data: { programs: rows }, meta: { timestamp: new Date().toISOString() } };
  });
  app.post('/api/programs', async request => {
    await requireUser(request, ['admin']);
    const input = parse(z.object({ name: z.string().min(2).max(120), description: z.string().max(2000).default('') }), request.body);
    const [program] = await db.insert(programs).values(input).returning();
    return { ok: true, program, data: { program }, meta: { timestamp: new Date().toISOString() } };
  });

  // Courses / Materias
  const handleListCourses = async (request: FastifyRequest) => {
    await requireUser(request, ['admin', 'teacher']);
    const rows = await db.select().from(courses).orderBy(courses.name);
    return { ok: true, courses: rows, data: { courses: rows }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/courses', handleListCourses);
  app.get('/api/v1/admin/materias', handleListCourses);

  const handleCreateCourse = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const input = parse(
      z
        .object({
          name: z.string().min(2).max(120),
          code: z.string().min(2).max(30),
          level: z.string().max(40).default('General'),
          description: z.string().max(2000).default(''),
          programId: uuid.nullable().optional(),
          gradingItems: gradingSchema,
          passScore: strictScoreSchema.default(6),
          greenThreshold: strictScoreSchema.default(8)
        })
        .refine(x => x.greenThreshold >= x.passScore, {
          message: 'El umbral de excelencia (verde) debe ser mayor o igual a la nota aprobatoria (ámbar).'
        }),
      request.body
    );
    const [duplicate] = await db.select({ id: courses.id }).from(courses).where(eq(courses.code, input.code.toUpperCase())).limit(1);
    if (duplicate) throw new ApiError(409, 'Ese código de curso ya existe.');

    const course = await db.transaction(async tx => {
      const [created] = await tx
        .insert(courses)
        .values({
          ...input,
          code: input.code.toUpperCase(),
          passScore: input.passScore.toFixed(2),
          greenThreshold: input.greenThreshold.toFixed(2),
          createdBy: actor.id
        })
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'course',
        entityId: created.id,
        after: created,
        request
      });
      return created;
    });
    return { ok: true, course, data: { course }, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/courses', handleCreateCourse);
  app.post('/api/v1/admin/materias', handleCreateCourse);

  // Groups
  const handleListGroups = async (request: FastifyRequest) => {
    const user = await requireUser(request);
    const rows = await db
      .select({
        id: groups.id,
        name: groups.name,
        term: groups.term,
        periodId: groups.periodId,
        periodStatus: academicPeriods.status,
        status: groups.status,
        publishedAt: groups.publishedAt,
        courseId: groups.courseId,
        courseName: courses.name,
        courseCode: courses.code,
        teacherId: groups.teacherId,
        teacherName: users.name,
        campusId: groups.campusId,
        maxCapacity: groups.maxCapacity,
        schedule: groups.schedule,
        classroom: groups.classroom,
        gradingItems: groups.gradingItems,
        passScore: groups.passScore,
        greenThreshold: groups.greenThreshold
      })
      .from(groups)
      .innerJoin(courses, eq(groups.courseId, courses.id))
      .innerJoin(users, eq(groups.teacherId, users.id))
      .innerJoin(academicPeriods, eq(groups.periodId, academicPeriods.id))
      .where(user.role === 'teacher' ? eq(groups.teacherId, user.id) : undefined)
      .orderBy(desc(groups.createdAt));

    const [activeCounts, campusRows] = await Promise.all([
      db
        .select({ groupId: enrollments.groupId, value: count() })
        .from(enrollments)
        .where(eq(enrollments.status, 'active'))
        .groupBy(enrollments.groupId),
      db.select().from(campuses)
    ]);
    const countMap = new Map(activeCounts.map(r => [r.groupId, r.value]));
    const campusMap = new Map(campusRows.map(c => [c.id, c.name]));

    const withCapacity = rows.map(row => {
      const enrolledCount = countMap.get(row.id) ?? 0;
      return {
        ...row,
        campusName: row.campusId ? (campusMap.get(row.campusId) ?? null) : null,
        enrolledCount,
        availableSpots: Math.max(0, row.maxCapacity - enrolledCount)
      };
    });

    if (user.role === 'student') {
      const enrolled = await db
        .select({ groupId: enrollments.groupId })
        .from(enrollments)
        .where(and(eq(enrollments.studentId, user.id), eq(enrollments.status, 'active')));
      const allowed = new Set(enrolled.map(x => x.groupId));
      const filtered = withCapacity.filter(row => allowed.has(row.id));
      return { ok: true, groups: filtered, data: { groups: filtered }, meta: { timestamp: new Date().toISOString() } };
    }
    return { ok: true, groups: withCapacity, data: { groups: withCapacity }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/groups', handleListGroups);
  app.get('/api/v1/admin/grupos', handleListGroups);
  app.get('/api/v1/docente/grupos', handleListGroups);

  const handleCreateGroup = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const input = parse(
      z.object({
        courseId: uuid,
        campusId: uuid.nullable().optional(),
        teacherId: uuid.optional(),
        name: z.string().min(2).max(100),
        periodId: uuid,
        maxCapacity: z.number().int().min(1).max(500).default(25),
        schedule: z.string().max(100).default('Lun–Vie 09:00–11:00'),
        classroom: z.string().max(40).default('Aula A-1'),
        gradingItems: gradingSchema.optional(),
        passScore: strictScoreSchema.optional(),
        greenThreshold: strictScoreSchema.optional()
      }),
      request.body
    );
    const [course] = await db.select().from(courses).where(eq(courses.id, input.courseId)).limit(1);
    if (!course) throw new ApiError(404, 'Curso no encontrado.');
    const [period] = await db.select().from(academicPeriods).where(eq(academicPeriods.id, input.periodId)).limit(1);
    if (!period) throw new ApiError(404, 'Periodo no encontrado.');
    if (period.status === 'closed') throw new ApiError(409, 'El periodo está cerrado.');
    const teacherId = actor.role === 'teacher' ? actor.id : input.teacherId;
    if (!teacherId) throw new ApiError(422, 'Selecciona un docente.');
    const [teacher] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, teacherId)).limit(1);
    if (!teacher || teacher.role !== 'teacher' || !teacher.active) throw new ApiError(422, 'Docente no válido.');

    let campusId = input.campusId ?? null;
    if (!campusId) {
      const [defaultCampus] = await db.select({ id: campuses.id }).from(campuses).limit(1);
      campusId = defaultCampus?.id ?? null;
    }

    const passVal = input.passScore ?? Number(course.passScore);
    const greenVal = input.greenThreshold ?? Math.max(passVal, Number(course.greenThreshold ?? 8));
    const initialItems = input.gradingItems ?? course.gradingItems;

    const group = await db.transaction(async tx => {
      const [created] = await tx
        .insert(groups)
        .values({
          courseId: input.courseId,
          campusId,
          teacherId,
          name: input.name,
          periodId: period.id,
          term: period.name,
          maxCapacity: input.maxCapacity,
          schedule: input.schedule,
          classroom: input.classroom,
          gradingItems: initialItems,
          passScore: passVal.toFixed(2),
          greenThreshold: greenVal.toFixed(2)
        })
        .returning();

      const synced = await syncGroupEvaluationItems(tx, created.id, initialItems);
      const finalGroup = { ...created, gradingItems: synced };

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'group',
        entityId: created.id,
        after: finalGroup,
        request
      });
      return finalGroup;
    });

    return { ok: true, group, data: { group }, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/groups', handleCreateGroup);
  app.post('/api/v1/admin/grupos', handleCreateGroup);

  // Update group rubrics & thresholds (/api/groups/:id/grading and /api/v1/docente/grupos/:id/rubros)
  const handleUpdateGrading = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(idParam, request.params);
    const group = await editableGroup(id, actor);
    await requireOpenGroup(group);
    if (group.status === 'published') throw new ApiError(409, 'Las ponderaciones están bloqueadas después de publicar.');

    const input = parse(
      z
        .object({
          gradingItems: gradingSchema,
          passScore: strictScoreSchema,
          greenThreshold: strictScoreSchema.optional()
        })
        .refine(x => x.greenThreshold === undefined || x.greenThreshold >= x.passScore, {
          message: 'El umbral verde debe ser mayor o igual a la nota aprobatoria.'
        }),
      request.body
    );

    const enrolled = await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.groupId, id));
    if (enrolled.length) {
      const recorded = await db
        .select({ id: grades.id })
        .from(grades)
        .where(inArray(grades.enrollmentId, enrolled.map(x => x.id)))
        .limit(1);
      if (recorded.length) throw new ApiError(409, 'No se pueden cambiar las ponderaciones cuando ya existen calificaciones.');
    }

    const greenVal = input.greenThreshold ?? Math.max(input.passScore, Number(group.greenThreshold ?? 8));

    const updated = await db.transaction(async tx => {
      const synced = await syncGroupEvaluationItems(tx, id, input.gradingItems);
      const [row] = await tx
        .update(groups)
        .set({
          gradingItems: synced,
          passScore: input.passScore.toFixed(2),
          greenThreshold: greenVal.toFixed(2)
        })
        .where(eq(groups.id, id))
        .returning();

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'update_grading',
        actionType: 'UPDATE',
        entityType: 'group',
        entityId: id,
        before: { gradingItems: group.gradingItems, passScore: group.passScore, greenThreshold: group.greenThreshold },
        after: { gradingItems: synced, passScore: row.passScore, greenThreshold: row.greenThreshold },
        request
      });
      return row;
    });

    return { ok: true, group: updated, data: { group: updated }, meta: { timestamp: new Date().toISOString() } };
  };
  app.patch('/api/groups/:id/grading', handleUpdateGrading);
  app.put('/api/v1/docente/grupos/:id/rubros', handleUpdateGrading);

  // Relational Rubrics endpoints (RF-04: add/remove individual rubric items validating sum <= 100%)
  const handleGetRubrics = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(idParam, request.params);
    const group = await editableGroup(id, actor);
    const rows = await db
      .select()
      .from(evaluationItems)
      .where(eq(evaluationItems.groupId, id))
      .orderBy(asc(evaluationItems.sortOrder));
    const items = rows.length
      ? rows.map(r => ({ id: r.id, key: r.key, label: r.name, weight: Number(r.weight) }))
      : group.gradingItems;
    const totalWeight = round2(items.reduce((s, i) => s + Number(i.weight), 0));
    return {
      ok: true,
      rubrics: items,
      totalWeight,
      availableWeight: round2(Math.max(0, 100 - totalWeight)),
      data: { rubrics: items, totalWeight, availableWeight: round2(Math.max(0, 100 - totalWeight)) },
      meta: { timestamp: new Date().toISOString() }
    };
  };
  app.get('/api/groups/:id/rubrics', handleGetRubrics);
  app.get('/api/v1/docente/grupos/:id/rubros', handleGetRubrics);

  const handleAddRubric = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(idParam, request.params);
    const group = await editableGroup(id, actor);
    await requireOpenGroup(group);
    if (group.status === 'published') throw new ApiError(409, 'Los rubros están bloqueados después de publicar.');

    const input = parse(
      z.object({
        key: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
        name: z.string().min(2).max(60),
        weight: z.number().min(0.01).max(100)
      }),
      request.body
    );

    const result = await db.transaction(async tx => {
      const [lockedGroup] = await tx.select().from(groups).where(eq(groups.id, id)).for('update').limit(1);
      const currentItems = lockedGroup.gradingItems;
      const currentSum = round2(currentItems.reduce((sum, item) => sum + Number(item.weight), 0));
      const available = round2(Math.max(0, 100 - currentSum));
      if (round2(currentSum + input.weight) > 100) {
        throw new ApiError(
          422,
          `La suma de rubros excedería el 100 % (actual: ${currentSum} %, disponible: ${available} %).`,
          'UNPROCESSABLE_ENTITY',
          [{ currentSum, availableWeight: available }]
        );
      }
      const key =
        input.key ||
        input.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '') ||
        `rubro_${currentItems.length + 1}`;
      if (currentItems.some(item => item.key === key)) {
        throw new ApiError(409, 'Ya existe un rubro con ese nombre o clave en este grupo.');
      }
      const nextItems = [...currentItems, { key, label: input.name.trim(), weight: round2(input.weight) }];
      const synced = await syncGroupEvaluationItems(tx, id, nextItems);
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create_rubric',
        actionType: 'INSERT',
        entityType: 'evaluation_item',
        entityId: id,
        before: currentItems,
        after: synced,
        request
      });
      return synced;
    });

    const totalWeight = round2(result.reduce((s, i) => s + Number(i.weight), 0));
    return {
      ok: true,
      rubrics: result,
      totalWeight,
      availableWeight: round2(Math.max(0, 100 - totalWeight)),
      data: { rubrics: result, totalWeight, availableWeight: round2(Math.max(0, 100 - totalWeight)) },
      meta: { timestamp: new Date().toISOString() }
    };
  };
  app.post('/api/groups/:id/rubrics', handleAddRubric);
  app.post('/api/v1/docente/grupos/:id/rubros', handleAddRubric);

  // Capacity-Checked Enrollment (RF-03)
  const handleEnrollStudent = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin']);
    const groupIdFromParams = (request.params as { id?: string })?.id;
    const body = parse(
      z.object({
        groupId: uuid.optional(),
        studentId: uuid
      }),
      request.body
    );
    const id = groupIdFromParams ?? body.groupId;
    if (!id) throw new ApiError(422, 'Especifica el grupo para inscribir.');

    const group = await editableGroup(id, actor);
    await requireOpenGroup(group);
    if (group.status === 'published') throw new ApiError(409, 'El grupo ya está publicado y no admite nuevas inscripciones.');

    const [student] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, body.studentId)).limit(1);
    if (!student || student.role !== 'student' || !student.active) throw new ApiError(422, 'Alumno no válido.');

    const enrollment = await db.transaction(async tx => {
      const [lockedGroup] = await tx.select().from(groups).where(eq(groups.id, id)).for('update').limit(1);
      const [existing] = await tx
        .select()
        .from(enrollments)
        .where(and(eq(enrollments.groupId, id), eq(enrollments.studentId, body.studentId)))
        .limit(1);
      if (existing && existing.status === 'active') {
        throw new ApiError(409, 'El alumno ya está inscrito en este grupo.');
      }

      const [activeCountRow] = await tx
        .select({ value: count() })
        .from(enrollments)
        .where(and(eq(enrollments.groupId, id), eq(enrollments.status, 'active')));
      if (activeCountRow.value >= lockedGroup.maxCapacity) {
        throw new ApiError(409, `Cupo máximo alcanzado (${lockedGroup.maxCapacity} alumnos).`);
      }

      const [created] = existing
        ? await tx
            .update(enrollments)
            .set({ status: 'active', enrolledAt: new Date() })
            .where(eq(enrollments.id, existing.id))
            .returning()
        : await tx.insert(enrollments).values({ groupId: id, studentId: body.studentId, status: 'active' }).returning();

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'enroll',
        actionType: 'INSERT',
        entityType: 'enrollment',
        entityId: created.id,
        after: created,
        request
      });
      return created;
    });

    return { ok: true, enrollment, data: { enrollment }, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/groups/:id/enroll', handleEnrollStudent);
  app.post('/api/v1/admin/inscripciones', handleEnrollStudent);

  // Sábana Digital / Gradebook (RF-05)
  const handleGetGradebook = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(idParam, request.params);
    const group = await editableGroup(id, actor);
    const [period] = await db
      .select({ status: academicPeriods.status })
      .from(academicPeriods)
      .where(eq(academicPeriods.id, group.periodId))
      .limit(1);
    const [course] = await db
      .select({ name: courses.name, code: courses.code })
      .from(courses)
      .where(eq(courses.id, group.courseId))
      .limit(1);

    const enrolledStudents = await db
      .select({
        enrollmentId: enrollments.id,
        enrollmentStatus: enrollments.status,
        studentId: users.id,
        name: users.name,
        email: users.email,
        enrollmentNumber: students.enrollmentNumber
      })
      .from(enrollments)
      .innerJoin(users, eq(enrollments.studentId, users.id))
      .leftJoin(students, eq(students.userId, users.id))
      .where(and(eq(enrollments.groupId, id), eq(enrollments.status, 'active')))
      .orderBy(users.name);

    const gradeRows = enrolledStudents.length
      ? await db.select().from(grades).where(inArray(grades.enrollmentId, enrolledStudents.map(x => x.enrollmentId)))
      : [];

    const byEnrollment = new Map<string, Record<string, { draft: number | null; published: number | null; notes: string | null }>>();
    for (const row of gradeRows) {
      const current = byEnrollment.get(row.enrollmentId) ?? {};
      current[row.itemKey] = {
        draft: row.draftScore == null ? null : Number(row.draftScore),
        published: row.publishedScore == null ? null : Number(row.publishedScore),
        notes: row.notes ?? null
      };
      byEnrollment.set(row.enrollmentId, current);
    }

    const passScoreNum = Number(group.passScore);
    const greenThresholdNum = Number(group.greenThreshold ?? 8);

    const studentRows = enrolledStudents.map(student => {
      const scores = byEnrollment.get(student.enrollmentId) ?? {};
      const draftScoresMap = Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, value.draft]));
      const publishedScoresMap = Object.fromEntries(Object.entries(scores).map(([key, value]) => [key, value.published]));
      const liveScoresMap = group.status === 'published' ? publishedScoresMap : draftScoresMap;
      const evaluation = evaluateProgress(group.gradingItems, liveScoresMap, {
        passScore: passScoreNum,
        greenThreshold: greenThresholdNum
      });

      return {
        ...student,
        enrollmentNumber: student.enrollmentNumber ?? `ZRM-26-${student.studentId.slice(0, 6).toUpperCase()}`,
        scores,
        draftAverage: average(group.gradingItems, draftScoresMap),
        publishedAverage: average(group.gradingItems, publishedScoresMap),
        ...evaluation
      };
    });

    const payload = {
      group: {
        ...group,
        courseName: course?.name ?? '',
        courseCode: course?.code ?? '',
        periodStatus: period?.status ?? 'closed',
        enrolledCount: enrolledStudents.length,
        availableSpots: Math.max(0, group.maxCapacity - enrolledStudents.length)
      },
      students: studentRows
    };

    return { ok: true, ...payload, data: payload, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/groups/:id/gradebook', handleGetGradebook);
  app.get('/api/v1/docente/grupos/:id/sabana', handleGetGradebook);

  // Batch Transactional Grade Capture with Two-Step Verification (RF-05)
  const handleBatchSaveGrades = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(idParam, request.params);
    const group = await editableGroup(id, actor);
    await requireOpenGroup(group);
    if (group.status === 'published') {
      throw new ApiError(409, 'Este grupo está bloqueado tras su cierre oficial. Solicita una corrección auditada.');
    }

    const input = parse(
      z.object({
        verified: z.literal(true),
        verificationStep: z.number().int().min(2).default(2),
        entries: z
          .array(
            z.object({
              enrollmentId: uuid,
              itemKey: z.string().min(1).max(40),
              score: strictScoreSchema.nullable(),
              notes: z.string().max(255).nullable().optional()
            })
          )
          .min(1)
          .max(2000)
      }),
      request.body,
      400
    );

    const validKeys = new Set(group.gradingItems.map(item => item.key));
    for (const entry of input.entries) {
      if (!validKeys.has(entry.itemKey)) {
        throw new ApiError(422, `El rubro "${entry.itemKey}" no pertenece a este grupo.`);
      }
    }

    const groupEnrollments = await db
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(and(eq(enrollments.groupId, id), eq(enrollments.status, 'active')));
    const validEnrollmentIds = new Set(groupEnrollments.map(e => e.id));
    for (const entry of input.entries) {
      if (!validEnrollmentIds.has(entry.enrollmentId)) {
        throw new ApiError(404, 'Una o más inscripciones no pertenecen a este grupo.');
      }
    }

    const rubricRows = await db.select().from(evaluationItems).where(eq(evaluationItems.groupId, id));
    const rubricIdByKey = new Map(rubricRows.map(r => [r.key, r.id]));

    const summary = await db.transaction(async tx => {
      const existingGrades = await tx
        .select()
        .from(grades)
        .where(inArray(grades.enrollmentId, Array.from(validEnrollmentIds)));
      const existingMap = new Map(existingGrades.map(g => [`${g.enrollmentId}:${g.itemKey}`, g]));

      let createdCount = 0;
      let updatedCount = 0;

      for (const entry of input.entries) {
        const key = `${entry.enrollmentId}:${entry.itemKey}`;
        const before = existingMap.get(key);
        const value = entry.score == null ? null : entry.score.toFixed(2);
        const prevValue = before?.draftScore ?? null;
        if (prevValue === value && (entry.notes === undefined || entry.notes === before?.notes)) {
          continue;
        }

        const evaluationItemId = rubricIdByKey.get(entry.itemKey) ?? null;

        // In draft/active capture mode, batch save with two-step verification updates both draftScore and live Kárdex visibility
        // while keeping group.status === 'draft' until official group lock/publication.
        const [saved] = before
          ? await tx
              .update(grades)
              .set({
                draftScore: value,
                evaluationItemId,
                ...(entry.notes !== undefined ? { notes: entry.notes } : {}),
                updatedBy: actor.id,
                updatedAt: new Date()
              })
              .where(eq(grades.id, before.id))
              .returning()
          : await tx
              .insert(grades)
              .values({
                enrollmentId: entry.enrollmentId,
                evaluationItemId,
                itemKey: entry.itemKey,
                draftScore: value,
                notes: entry.notes ?? null,
                updatedBy: actor.id
              })
              .returning();

        if (before) updatedCount++;
        else createdCount++;

        await recordAudit(tx, {
          actorId: actor.id,
          action: before ? 'grade_batch_update' : 'grade_batch_insert',
          actionType: before ? 'UPDATE' : 'INSERT',
          entityType: 'grade',
          entityId: saved.id,
          before: before ? { itemKey: entry.itemKey, score: before.draftScore, notes: before.notes } : null,
          after: { itemKey: entry.itemKey, score: value, notes: saved.notes, verifiedStep: input.verificationStep },
          request
        });
      }

      return { createdCount, updatedCount, totalProcessed: createdCount + updatedCount };
    });

    return { ok: true, ...summary, data: summary, meta: { timestamp: new Date().toISOString() } };
  };
  app.put('/api/groups/:id/grades/batch', handleBatchSaveGrades);
  app.put('/api/v1/docente/grupos/:id/calificaciones', handleBatchSaveGrades);

  // Single-cell grade update (backward compatibility)
  app.put('/api/groups/:id/grades/:enrollmentId', async request => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id, enrollmentId } = parse(z.object({ id: uuid, enrollmentId: uuid }), request.params);
    const group = await editableGroup(id, actor);
    await requireOpenGroup(group);
    if (group.status === 'published') {
      throw new ApiError(409, 'Las notas publicadas solo se modifican mediante una solicitud de corrección.');
    }
    const input = parse(z.object({ itemKey: z.string(), score: strictScoreSchema.nullable() }), request.body, 400);
    if (!group.gradingItems.some(item => item.key === input.itemKey)) {
      throw new ApiError(422, 'Evaluación no válida para este grupo.');
    }
    const [enrollment] = await db
      .select()
      .from(enrollments)
      .where(and(eq(enrollments.id, enrollmentId), eq(enrollments.groupId, id)))
      .limit(1);
    if (!enrollment) throw new ApiError(404, 'Inscripción no encontrada.');

    const grade = await db.transaction(async tx => {
      const [before] = await tx
        .select()
        .from(grades)
        .where(and(eq(grades.enrollmentId, enrollmentId), eq(grades.itemKey, input.itemKey)))
        .limit(1);
      const [rubric] = await tx
        .select({ id: evaluationItems.id })
        .from(evaluationItems)
        .where(and(eq(evaluationItems.groupId, id), eq(evaluationItems.key, input.itemKey)))
        .limit(1);
      const value = input.score == null ? null : input.score.toFixed(2);
      const [saved] = before
        ? await tx
            .update(grades)
            .set({ draftScore: value, evaluationItemId: rubric?.id ?? null, updatedBy: actor.id, updatedAt: new Date() })
            .where(eq(grades.id, before.id))
            .returning()
        : await tx
            .insert(grades)
            .values({
              enrollmentId,
              evaluationItemId: rubric?.id ?? null,
              itemKey: input.itemKey,
              draftScore: value,
              updatedBy: actor.id
            })
            .returning();

      await recordAudit(tx, {
        actorId: actor.id,
        action: 'grade_draft',
        actionType: before ? 'UPDATE' : 'INSERT',
        entityType: 'grade',
        entityId: saved.id,
        before: { score: before?.draftScore ?? null },
        after: { score: value },
        request
      });
      return saved;
    });

    return { ok: true, grade, data: { grade }, meta: { timestamp: new Date().toISOString() } };
  });

  // Official Group Lock & Publication (Stage 2 Verification Lock)
  app.post('/api/groups/:id/publish', async request => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(idParam, request.params);
    const group = await editableGroup(id, actor);
    await requireOpenGroup(group);
    if (group.status === 'published') throw new ApiError(409, 'Este grupo ya fue publicado. Usa el flujo de correcciones.');
    parse(z.object({ confirm: z.literal(true) }), request.body);
    const allEnrollments = await db
      .select()
      .from(enrollments)
      .where(and(eq(enrollments.groupId, id), eq(enrollments.status, 'active')));
    if (!allEnrollments.length) throw new ApiError(422, 'Inscriba al menos un alumno antes de publicar.');
    const allGrades = await db.select().from(grades).where(inArray(grades.enrollmentId, allEnrollments.map(x => x.id)));
    for (const enrollment of allEnrollments) {
      const scores = Object.fromEntries(
        allGrades
          .filter(x => x.enrollmentId === enrollment.id)
          .map(x => [x.itemKey, x.draftScore == null ? null : Number(x.draftScore)])
      );
      if (average(group.gradingItems, scores) == null) {
        throw new ApiError(422, 'Faltan calificaciones por capturar; completa la sábana antes de publicar.');
      }
    }
    await db.transaction(async tx => {
      for (const grade of allGrades) {
        const [updated] = await tx.update(grades).set({ publishedScore: grade.draftScore }).where(eq(grades.id, grade.id)).returning();
        if (grade.publishedScore !== updated.publishedScore) {
          await recordAudit(tx, {
            actorId: actor.id,
            action: 'grade_publish',
            actionType: 'UPDATE',
            entityType: 'grade',
            entityId: grade.id,
            before: { score: grade.publishedScore },
            after: { score: updated.publishedScore },
            request
          });
        }
      }
      await tx.update(groups).set({ status: 'published', publishedAt: new Date() }).where(eq(groups.id, id));
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'publish',
        actionType: 'UPDATE',
        entityType: 'group',
        entityId: id,
        after: { publishedCount: allGrades.length },
        request
      });
    });
    return { ok: true, data: { published: true }, meta: { timestamp: new Date().toISOString() } };
  });

  // Real-Time Student Kárdex (RF-06)
  const handleGetKardex = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['student']);
    const [studentProfile] = await db.select().from(students).where(eq(students.userId, actor.id)).limit(1);
    const rows = await db
      .select({
        enrollmentId: enrollments.id,
        enrollmentStatus: enrollments.status,
        groupId: groups.id,
        groupName: groups.name,
        groupStatus: groups.status,
        term: groups.term,
        schedule: groups.schedule,
        classroom: groups.classroom,
        courseName: courses.name,
        courseCode: courses.code,
        courseLevel: courses.level,
        gradingItems: groups.gradingItems,
        passScore: groups.passScore,
        greenThreshold: groups.greenThreshold,
        publishedAt: groups.publishedAt,
        teacherName: users.name
      })
      .from(enrollments)
      .innerJoin(groups, eq(enrollments.groupId, groups.id))
      .innerJoin(courses, eq(groups.courseId, courses.id))
      .innerJoin(users, eq(groups.teacherId, users.id))
      .where(eq(enrollments.studentId, actor.id))
      .orderBy(desc(groups.createdAt));

    const gradeRows = rows.length
      ? await db.select().from(grades).where(inArray(grades.enrollmentId, rows.map(x => x.enrollmentId)))
      : [];

    const records = rows.map(row => {
      // When group is officially published/locked, show publishedScore (so pending unapproved corrections never leak!).
      // When group is in active/live capture mode, show real-time verified draftScore immediately!
      const isPublished = row.groupStatus === 'published';
      const scores = Object.fromEntries(
        gradeRows
          .filter(x => x.enrollmentId === row.enrollmentId)
          .map(x => {
            const rawVal = isPublished ? x.publishedScore : (x.publishedScore ?? x.draftScore);
            return [x.itemKey, rawVal == null ? null : Number(rawVal)];
          })
          .filter(([, val]) => val != null)
      ) as Record<string, number>;

      const progress = evaluateProgress(row.gradingItems, scores, {
        passScore: Number(row.passScore),
        greenThreshold: Number(row.greenThreshold ?? 8)
      });

      const final = isPublished ? progress.finalAverage : progress.effectiveAverage;

      return {
        ...row,
        scores,
        final,
        ...progress,
        isOfficial: isPublished
      };
    });

    const evaluatedRecords = records.filter(r => r.effectiveAverage != null);
    const generalAverage = evaluatedRecords.length
      ? round2(evaluatedRecords.reduce((sum, r) => sum + Number(r.effectiveAverage), 0) / evaluatedRecords.length)
      : null;

    const payload = {
      student: {
        id: actor.id,
        name: actor.name,
        email: actor.email,
        enrollmentNumber: studentProfile?.enrollmentNumber ?? `ZRM-26-${actor.id.slice(0, 6).toUpperCase()}`,
        academicStatus: studentProfile?.academicStatus ?? 'enrolled'
      },
      generalAverage,
      records
    };

    return { ok: true, ...payload, data: payload, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/kardex', handleGetKardex);
  app.get('/api/v1/estudiante/kardex', handleGetKardex);

  // Administrative Audit Log with Filters (RF-08)
  const handleGetAudit = async (request: FastifyRequest) => {
    await requireUser(request, ['admin']);
    const query = parse(
      z.object({
        entityType: z.string().optional(),
        actionType: z.enum(['INSERT', 'UPDATE', 'DELETE']).optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional()
      }),
      request.query
    );

    const conditions = [];
    if (query.entityType) conditions.push(eq(auditLogs.entityType, query.entityType));
    if (query.actionType) conditions.push(eq(auditLogs.actionType, query.actionType));
    if (query.from) conditions.push(gte(auditLogs.createdAt, new Date(`${query.from}T00:00:00Z`)));
    if (query.to) conditions.push(lte(auditLogs.createdAt, new Date(`${query.to}T23:59:59Z`)));

    const events = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        actionType: auditLogs.actionType,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        before: auditLogs.before,
        after: auditLogs.after,
        sourceIp: auditLogs.sourceIp,
        createdAt: auditLogs.createdAt,
        actorName: users.name,
        actorEmail: users.email
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.actorId, users.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(150);

    return { ok: true, events, data: { events }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/audit', handleGetAudit);
  app.get('/api/v1/admin/auditoria', handleGetAudit);
}
