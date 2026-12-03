import { and, desc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../db/index.js';
import { academicPeriods, courses, enrollments, gradeCorrections, grades, groups, users } from '../db/schema.js';
import { ApiError, parse, recordAudit, requireUser, uuid } from '../lib/http.js';

const idParam = z.object({ id: uuid });
const dateField = z.iso.date().nullable().optional();

export async function academicWorkflowRoutes(app: FastifyInstance) {
  const handleListPeriods = async (request: FastifyRequest) => {
    await requireUser(request);
    const periods = await db.select().from(academicPeriods).orderBy(desc(academicPeriods.createdAt));
    return { ok: true, periods, data: { periods }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/periods', handleListPeriods);
  app.get('/api/v1/admin/periodos', handleListPeriods);

  const handleCreatePeriod = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin']);
    const input = parse(
      z
        .object({ name: z.string().trim().min(3).max(80), startsOn: dateField, endsOn: dateField })
        .refine(x => !x.startsOn || !x.endsOn || x.startsOn <= x.endsOn, {
          message: 'La fecha final debe ser posterior al inicio.'
        }),
      request.body
    );
    const [existing] = await db.select({ id: academicPeriods.id }).from(academicPeriods).where(eq(academicPeriods.name, input.name)).limit(1);
    if (existing) throw new ApiError(409, 'Ya existe un periodo con ese nombre.');
    const period = await db.transaction(async tx => {
      const [created] = await tx
        .insert(academicPeriods)
        .values({ name: input.name, startsOn: input.startsOn ?? null, endsOn: input.endsOn ?? null, active: true })
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'period',
        entityId: created.id,
        after: created,
        request
      });
      return created;
    });
    return { ok: true, period, data: { period }, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/periods', handleCreatePeriod);
  app.post('/api/v1/admin/periodos', handleCreatePeriod);

  app.post('/api/periods/:id/close', async request => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(idParam, request.params);
    parse(z.object({ confirm: z.literal(true) }), request.body);
    return db.transaction(async tx => {
      const [period] = await tx.select().from(academicPeriods).where(eq(academicPeriods.id, id)).for('update').limit(1);
      if (!period) throw new ApiError(404, 'Periodo no encontrado.');
      if (period.status === 'closed') throw new ApiError(409, 'Este periodo ya está cerrado.');
      const periodGroups = await tx.select({ id: groups.id, status: groups.status }).from(groups).where(eq(groups.periodId, id));
      if (periodGroups.some(group => group.status !== 'published')) {
        throw new ApiError(409, 'Publica todos los grupos del periodo antes de cerrarlo.');
      }
      const pending = periodGroups.length
        ? await tx
            .select({ id: gradeCorrections.id })
            .from(gradeCorrections)
            .where(and(inArray(gradeCorrections.groupId, periodGroups.map(group => group.id)), eq(gradeCorrections.status, 'pending')))
            .limit(1)
        : [];
      if (pending.length) throw new ApiError(409, 'Resuelve las correcciones pendientes antes de cerrar el periodo.');
      const [updated] = await tx
        .update(academicPeriods)
        .set({ status: 'closed', active: false, closedAt: new Date() })
        .where(eq(academicPeriods.id, id))
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'close',
        actionType: 'UPDATE',
        entityType: 'period',
        entityId: id,
        before: { status: period.status },
        after: { status: updated.status, closedAt: updated.closedAt },
        request
      });
      return { ok: true, period: updated, data: { period: updated }, meta: { timestamp: new Date().toISOString() } };
    });
  });

  app.post('/api/periods/:id/reopen', async request => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(idParam, request.params);
    const { reason } = parse(z.object({ reason: z.string().trim().min(12).max(500) }), request.body);
    const [period] = await db.select().from(academicPeriods).where(eq(academicPeriods.id, id)).limit(1);
    if (!period) throw new ApiError(404, 'Periodo no encontrado.');
    if (period.status === 'open') throw new ApiError(409, 'Este periodo ya está abierto.');
    const updated = await db.transaction(async tx => {
      const [row] = await tx
        .update(academicPeriods)
        .set({ status: 'open', active: true, closedAt: null })
        .where(eq(academicPeriods.id, id))
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'reopen',
        actionType: 'UPDATE',
        entityType: 'period',
        entityId: id,
        before: { status: 'closed' },
        after: { status: 'open', reason },
        request
      });
      return row;
    });
    return { ok: true, period: updated, data: { period: updated }, meta: { timestamp: new Date().toISOString() } };
  });

  app.get('/api/corrections', async request => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { status } = parse(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional() }), request.query);
    const rows = await db
      .select({
        id: gradeCorrections.id,
        groupId: gradeCorrections.groupId,
        groupName: groups.name,
        courseName: courses.name,
        term: groups.term,
        gradingItems: groups.gradingItems,
        enrollmentId: gradeCorrections.enrollmentId,
        itemKey: gradeCorrections.itemKey,
        previousScore: gradeCorrections.previousScore,
        proposedScore: gradeCorrections.proposedScore,
        reason: gradeCorrections.reason,
        status: gradeCorrections.status,
        requestedBy: gradeCorrections.requestedBy,
        requestedAt: gradeCorrections.requestedAt,
        reviewedAt: gradeCorrections.reviewedAt,
        reviewNote: gradeCorrections.reviewNote,
        studentName: users.name,
        teacherId: groups.teacherId
      })
      .from(gradeCorrections)
      .innerJoin(groups, eq(gradeCorrections.groupId, groups.id))
      .innerJoin(courses, eq(groups.courseId, courses.id))
      .innerJoin(enrollments, eq(gradeCorrections.enrollmentId, enrollments.id))
      .innerJoin(users, eq(enrollments.studentId, users.id))
      .where(
        and(
          status ? eq(gradeCorrections.status, status) : undefined,
          actor.role === 'teacher' ? eq(groups.teacherId, actor.id) : undefined
        )
      )
      .orderBy(desc(gradeCorrections.requestedAt))
      .limit(200);
    const corrections = rows.map(({ gradingItems, ...row }) => ({
      ...row,
      itemLabel: gradingItems.find(item => item.key === row.itemKey)?.label ?? row.itemKey
    }));
    return { ok: true, corrections, data: { corrections }, meta: { timestamp: new Date().toISOString() } };
  });

  app.post('/api/groups/:id/corrections', async request => {
    const actor = await requireUser(request, ['teacher']);
    const { id } = parse(idParam, request.params);
    const input = parse(
      z.object({
        enrollmentId: uuid,
        itemKey: z.string().min(1).max(40),
        proposedScore: z.number().min(0).max(10),
        reason: z.string().trim().min(12).max(1000)
      }),
      request.body
    );
    const [group] = await db.select().from(groups).where(eq(groups.id, id)).limit(1);
    if (!group) throw new ApiError(404, 'Grupo no encontrado.');
    if (group.teacherId !== actor.id) throw new ApiError(403, 'Solo el docente del grupo puede solicitar correcciones.');
    if (group.status !== 'published') throw new ApiError(409, 'Publica el grupo antes de solicitar correcciones.');
    const [period] = await db
      .select({ status: academicPeriods.status })
      .from(academicPeriods)
      .where(eq(academicPeriods.id, group.periodId))
      .limit(1);
    if (period?.status !== 'open') throw new ApiError(409, 'El periodo está cerrado.');
    if (!group.gradingItems.some(item => item.key === input.itemKey)) {
      throw new ApiError(422, 'Evaluación no válida para este grupo.');
    }
    const [enrollment] = await db
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(and(eq(enrollments.id, input.enrollmentId), eq(enrollments.groupId, id)))
      .limit(1);
    if (!enrollment) throw new ApiError(404, 'Alumno no inscrito en este grupo.');
    const [grade] = await db
      .select()
      .from(grades)
      .where(and(eq(grades.enrollmentId, input.enrollmentId), eq(grades.itemKey, input.itemKey)))
      .limit(1);
    if (!grade?.publishedScore) throw new ApiError(409, 'No existe una nota publicada para corregir.');
    if (Number(grade.publishedScore) === input.proposedScore) {
      throw new ApiError(422, 'La nota propuesta debe ser diferente a la publicada.');
    }
    const [pending] = await db
      .select({ id: gradeCorrections.id })
      .from(gradeCorrections)
      .where(
        and(
          eq(gradeCorrections.enrollmentId, input.enrollmentId),
          eq(gradeCorrections.itemKey, input.itemKey),
          eq(gradeCorrections.status, 'pending')
        )
      )
      .limit(1);
    if (pending) throw new ApiError(409, 'Ya existe una corrección pendiente para esta evaluación.');

    const correction = await db.transaction(async tx => {
      const [created] = await tx
        .insert(gradeCorrections)
        .values({
          groupId: id,
          enrollmentId: input.enrollmentId,
          itemKey: input.itemKey,
          previousScore: grade.publishedScore!,
          proposedScore: input.proposedScore.toFixed(2),
          reason: input.reason,
          requestedBy: actor.id
        })
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'correction_request',
        actionType: 'INSERT',
        entityType: 'correction',
        entityId: created.id,
        after: created,
        request
      });
      return created;
    });

    return { ok: true, correction, data: { correction }, meta: { timestamp: new Date().toISOString() } };
  });

  app.post('/api/corrections/:id/review', async request => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(idParam, request.params);
    const input = parse(
      z
        .object({ decision: z.enum(['approved', 'rejected']), note: z.string().trim().max(500).default('') })
        .refine(x => x.decision !== 'rejected' || x.note.length >= 8, {
          message: 'Explica por qué se rechaza la solicitud.'
        }),
      request.body
    );
    return db.transaction(async tx => {
      const [correction] = await tx.select().from(gradeCorrections).where(eq(gradeCorrections.id, id)).for('update').limit(1);
      if (!correction) throw new ApiError(404, 'Solicitud no encontrada.');
      if (correction.status !== 'pending') throw new ApiError(409, 'La solicitud ya fue revisada.');
      if (correction.requestedBy === actor.id) throw new ApiError(403, 'No puedes aprobar tu propia solicitud.');
      const [group] = await tx.select().from(groups).where(eq(groups.id, correction.groupId)).limit(1);
      const [period] = await tx.select().from(academicPeriods).where(eq(academicPeriods.id, group.periodId)).limit(1);
      if (period.status !== 'open') throw new ApiError(409, 'El periodo está cerrado.');
      if (input.decision === 'approved') {
        const [grade] = await tx
          .select()
          .from(grades)
          .where(and(eq(grades.enrollmentId, correction.enrollmentId), eq(grades.itemKey, correction.itemKey)))
          .for('update')
          .limit(1);
        if (!grade || grade.publishedScore !== correction.previousScore) {
          throw new ApiError(409, 'La nota publicada cambió. Revisa la solicitud antes de continuar.');
        }
        await tx
          .update(grades)
          .set({
            draftScore: correction.proposedScore,
            publishedScore: correction.proposedScore,
            updatedBy: actor.id,
            updatedAt: new Date()
          })
          .where(eq(grades.id, grade.id));
        await recordAudit(tx, {
          actorId: actor.id,
          action: 'grade_correction',
          actionType: 'UPDATE',
          entityType: 'grade',
          entityId: grade.id,
          before: { score: grade.publishedScore },
          after: { score: correction.proposedScore, reason: correction.reason, correctionId: correction.id },
          request
        });
      }
      const [updated] = await tx
        .update(gradeCorrections)
        .set({ status: input.decision, reviewNote: input.note || null, reviewedBy: actor.id, reviewedAt: new Date() })
        .where(eq(gradeCorrections.id, id))
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: `correction_${input.decision}`,
        actionType: 'UPDATE',
        entityType: 'correction',
        entityId: id,
        before: { status: correction.status },
        after: { status: updated.status, note: input.note },
        request
      });
      return { ok: true, correction: updated, data: { correction: updated }, meta: { timestamp: new Date().toISOString() } };
    });
  });
}
