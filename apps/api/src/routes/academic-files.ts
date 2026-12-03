import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { and, count, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { db } from '../db/index.js';
import { academicPeriods, courses, enrollments, evaluationItems, grades, groups, students, users } from '../db/schema.js';
import { average, evaluateProgress } from '../lib/grading.js';
import { ApiError, parse, recordAudit, requireUser, uuid } from '../lib/http.js';

type ScoreRow = {
  enrollmentId: string;
  name: string;
  email: string;
  scores: Record<string, number | null>;
  final: number | null;
  effectiveAverage: number | null;
  evaluatedPercentage: number;
  semaphoreCode: string;
  semaphoreLabel: string;
};
const safeText = (value: string) => (/^[=+@\-\t\r]/.test(value) ? `'${value}` : value);
const fileName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50) || 'reporte';

async function readXlsx(value: unknown) {
  const { base64 } = parse(z.object({ base64: z.string().min(20).max(750_000).regex(/^[A-Za-z0-9+/]+={0,2}$/) }), value);
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length > 550_000 || buffer.subarray(0, 2).toString() !== 'PK') {
    throw new ApiError(422, 'El archivo debe ser un Excel .xlsx válido de menos de 550 KB.');
  }
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0 || eocd + 22 > buffer.length) throw new ApiError(422, 'El archivo Excel está incompleto.');
  const entries = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (entries > 100 || centralSize > buffer.length || offset + centralSize > buffer.length) {
    throw new ApiError(422, 'El archivo Excel es demasiado grande o no es válido.');
  }
  let uncompressed = 0;
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50 || (buffer.readUInt16LE(offset + 8) & 1)) {
      throw new ApiError(422, 'El archivo Excel no es válido o está protegido.');
    }
    uncompressed += buffer.readUInt32LE(offset + 24);
    if (uncompressed > 8_000_000) throw new ApiError(422, 'El contenido del Excel supera el límite permitido.');
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
  if (offset > buffer.length) throw new ApiError(422, 'El archivo Excel está incompleto.');
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new ApiError(422, 'No se pudo leer el archivo Excel. Descarga una plantilla nueva.');
  }
  return workbook;
}

async function groupData(id: string, actor: Awaited<ReturnType<typeof requireUser>>) {
  const [group] = await db.select().from(groups).where(eq(groups.id, id)).limit(1);
  if (!group) throw new ApiError(404, 'Grupo no encontrado.');
  if (actor.role !== 'admin' && (actor.role !== 'teacher' || group.teacherId !== actor.id)) {
    throw new ApiError(403, 'No puedes consultar este grupo.');
  }
  const [course] = await db.select({ name: courses.name, code: courses.code }).from(courses).where(eq(courses.id, group.courseId)).limit(1);
  const enrolledStudents = await db
    .select({ enrollmentId: enrollments.id, name: users.name, email: users.email })
    .from(enrollments)
    .innerJoin(users, eq(enrollments.studentId, users.id))
    .where(and(eq(enrollments.groupId, id), eq(enrollments.status, 'active')))
    .orderBy(users.name);
  const gradeRows = enrolledStudents.length
    ? await db.select().from(grades).where(inArray(grades.enrollmentId, enrolledStudents.map(x => x.enrollmentId)))
    : [];
  const rows: ScoreRow[] = enrolledStudents.map(student => {
    const scores = Object.fromEntries(
      gradeRows
        .filter(grade => grade.enrollmentId === student.enrollmentId)
        .map(grade => [
          grade.itemKey,
          (group.status === 'published' ? grade.publishedScore : grade.draftScore) == null
            ? null
            : Number(group.status === 'published' ? grade.publishedScore : grade.draftScore)
        ])
    );
    const evalProgress = evaluateProgress(group.gradingItems, scores, {
      passScore: Number(group.passScore),
      greenThreshold: Number(group.greenThreshold ?? 8)
    });
    return {
      ...student,
      scores,
      final: average(group.gradingItems, scores),
      effectiveAverage: evalProgress.effectiveAverage,
      evaluatedPercentage: evalProgress.evaluatedPercentage,
      semaphoreCode: evalProgress.semaphoreCode,
      semaphoreLabel: evalProgress.semaphoreLabel
    };
  });
  return { group, course, rows };
}

function asPdf(write: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', chunk => chunks.push(Buffer.from(chunk)));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    try {
      write(doc);
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

export async function academicFileRoutes(app: FastifyInstance) {
  app.get('/api/groups/:id/export.xlsx', async (request, reply) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const { group, course, rows } = await groupData(id, actor);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Zenith Rating Manager';
    const sheet = workbook.addWorksheet('Calificaciones');
    sheet.addRow([safeText(`${course.name} · ${group.name}`)]);
    sheet.addRow([safeText(`${group.term} · ${group.status === 'published' ? 'Publicado' : 'Borrador'}`)]);
    sheet.addRow(['ZRM_GROUP_ID', group.id, 'ZRM_KEYS', JSON.stringify(group.gradingItems.map(item => item.key))]);
    sheet.getRow(3).hidden = true;
    sheet.addRow(['Alumno', 'Correo', ...group.gradingItems.map(item => safeText(`${item.label} (${item.weight}%)`)), 'Promedio']);
    for (const row of rows) {
      sheet.addRow([safeText(row.name), safeText(row.email), ...group.gradingItems.map(item => row.scores[item.key] ?? null), row.final]);
    }
    sheet.columns = [{ width: 30 }, { width: 34 }, ...group.gradingItems.map(() => ({ width: 18 })), { width: 17 }];
    sheet.getRow(1).font = { bold: true, size: 16, color: { argb: 'FF0B1F3A' } };
    sheet.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3A' } };
    sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 4 }];
    sheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: Math.max(4, rows.length + 4), column: group.gradingItems.length + 3 }
    };
    for (let row = 5; row <= rows.length + 4; row++) {
      for (let col = 3; col <= group.gradingItems.length + 3; col++) sheet.getCell(row, col).numFmt = '0.00';
    }
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    reply.header('Content-Disposition', `attachment; filename="${fileName(course.code)}-${fileName(group.name)}.xlsx"`);
    return reply.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);
  });

  app.post('/api/groups/:id/import.xlsx', async request => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const { group, rows } = await groupData(id, actor);
    const [period] = await db.select({ status: academicPeriods.status }).from(academicPeriods).where(eq(academicPeriods.id, group.periodId)).limit(1);
    if (period?.status !== 'open' || group.status !== 'draft') {
      throw new ApiError(409, 'Solo se importan notas de grupos en borrador y periodos abiertos.');
    }
    if (rows.length > 500) throw new ApiError(422, 'El límite de importación es de 500 alumnos por grupo.');
    const workbook = await readXlsx(request.body);
    const sheet = workbook.getWorksheet('Calificaciones');
    if (
      !sheet ||
      sheet.getCell('A3').value !== 'ZRM_GROUP_ID' ||
      sheet.getCell('B3').value !== id ||
      sheet.getCell('C3').value !== 'ZRM_KEYS' ||
      sheet.getCell('D3').value !== JSON.stringify(group.gradingItems.map(item => item.key))
    ) {
      throw new ApiError(422, 'La plantilla no corresponde a este grupo o sus evaluaciones cambiaron.');
    }
    if (sheet.rowCount > rows.length + 4) {
      throw new ApiError(422, 'La plantilla contiene filas adicionales. Descarga una versión nueva.');
    }
    const byEmail = new Map(rows.map(row => [row.email.toLowerCase(), row]));
    const updates: { enrollmentId: string; itemKey: string; value: string | null }[] = [];
    const seen = new Set<string>();
    for (let rowNo = 5; rowNo <= rows.length + 4; rowNo++) {
      const emailValue = sheet.getCell(rowNo, 2).value;
      if (typeof emailValue !== 'string') throw new ApiError(422, `Fila ${rowNo}: falta el correo del alumno.`);
      const email = emailValue.toLowerCase().trim();
      const student = byEmail.get(email);
      if (!student || seen.has(email)) throw new ApiError(422, `Fila ${rowNo}: el alumno no pertenece al grupo o está duplicado.`);
      seen.add(email);
      for (let index = 0; index < group.gradingItems.length; index++) {
        const raw = sheet.getCell(rowNo, index + 3).value;
        if (raw != null && raw !== '' && typeof raw !== 'number') {
          throw new ApiError(422, `Fila ${rowNo}: usa números de 0 a 10, sin fórmulas.`);
        }
        if (
          typeof raw === 'number' &&
          (!Number.isFinite(raw) || raw < 0 || raw > 10 || Math.abs(Math.round(raw * 100) - raw * 100) > 1e-8)
        ) {
          throw new ApiError(422, `Fila ${rowNo}: las notas deben estar entre 0 y 10 con hasta dos decimales.`);
        }
        updates.push({
          enrollmentId: student.enrollmentId,
          itemKey: group.gradingItems[index].key,
          value: raw === '' || raw == null ? null : Number(raw).toFixed(2)
        });
      }
    }
    if (seen.size !== rows.length) throw new ApiError(422, 'La plantilla no incluye a todos los alumnos inscritos.');

    const rubricRows = await db.select().from(evaluationItems).where(eq(evaluationItems.groupId, id));
    const rubricIdByKey = new Map(rubricRows.map(r => [r.key, r.id]));

    await db.transaction(async tx => {
      for (const update of updates) {
        const evaluationItemId = rubricIdByKey.get(update.itemKey) ?? null;
        await tx
          .insert(grades)
          .values({
            enrollmentId: update.enrollmentId,
            evaluationItemId,
            itemKey: update.itemKey,
            draftScore: update.value,
            updatedBy: actor.id
          })
          .onConflictDoUpdate({
            target: [grades.enrollmentId, grades.itemKey],
            set: {
              draftScore: update.value,
              evaluationItemId,
              updatedBy: actor.id,
              updatedAt: new Date()
            }
          });
      }
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'grade_import',
        actionType: 'UPDATE',
        entityType: 'group',
        entityId: id,
        after: { students: rows.length, scores: updates.length },
        request
      });
    });
    return { imported: rows.length, scores: updates.length };
  });

  app.get('/api/groups/:id/roster.xlsx', async (request, reply) => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const { group, rows } = await groupData(id, actor);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Zenith Rating Manager';
    const sheet = workbook.addWorksheet('Inscripciones');
    sheet.addRow([safeText(`Inscripciones · ${group.name}`)]);
    sheet.addRow(['ZRM_GROUP_ID', group.id]);
    sheet.getRow(2).hidden = true;
    sheet.addRow(['Correo institucional', 'Alumno']);
    for (const row of rows) sheet.addRow([safeText(row.email), safeText(row.name)]);
    sheet.columns = [{ width: 38 }, { width: 34 }];
    sheet.getRow(1).font = { bold: true, size: 16, color: { argb: 'FF0B1F3A' } };
    sheet.getRow(3).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B1F3A' } };
    sheet.views = [{ state: 'frozen', ySplit: 3 }];
    reply.header('Content-Disposition', `attachment; filename="inscripciones-${fileName(group.name)}.xlsx"`);
    return reply.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(await workbook.xlsx.writeBuffer()));
  });

  app.post('/api/groups/:id/import-roster.xlsx', async request => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const { group, rows } = await groupData(id, actor);
    const [period] = await db.select({ status: academicPeriods.status }).from(academicPeriods).where(eq(academicPeriods.id, group.periodId)).limit(1);
    if (period?.status !== 'open' || group.status !== 'draft') {
      throw new ApiError(409, 'Solo se inscriben alumnos en grupos en borrador y periodos abiertos.');
    }
    const workbook = await readXlsx(request.body);
    const sheet = workbook.getWorksheet('Inscripciones');
    if (!sheet || sheet.getCell('A2').value !== 'ZRM_GROUP_ID' || sheet.getCell('B2').value !== id) {
      throw new ApiError(422, 'La plantilla de inscripciones no corresponde a este grupo.');
    }
    if (sheet.rowCount > 503) throw new ApiError(422, 'La plantilla permite hasta 500 alumnos.');
    const emails: string[] = [];
    for (let rowNo = 4; rowNo <= sheet.rowCount; rowNo++) {
      const raw = sheet.getCell(rowNo, 1).value;
      if (raw == null || raw === '') continue;
      if (typeof raw !== 'string' || !z.email().safeParse(raw.trim()).success) {
        throw new ApiError(422, `Fila ${rowNo}: escribe un correo institucional válido.`);
      }
      emails.push(raw.trim().toLowerCase());
    }
    if (new Set(emails).size !== emails.length) throw new ApiError(422, 'La plantilla contiene correos duplicados.');
    const existing = new Set(rows.map(row => row.email.toLowerCase()));
    const newEmails = emails.filter(email => !existing.has(email));
    const accounts = newEmails.length
      ? await db
          .select({ id: users.id, email: users.email, role: users.role, active: users.active })
          .from(users)
          .where(inArray(users.email, newEmails))
      : [];
    const byEmail = new Map(accounts.map(account => [account.email, account]));
    for (const email of newEmails) {
      const account = byEmail.get(email);
      if (!account || account.role !== 'student' || !account.active) {
        throw new ApiError(422, `${email} no corresponde a una cuenta activa de alumno. Da de alta la cuenta primero.`);
      }
    }
    await db.transaction(async tx => {
      const [lockedGroup] = await tx.select().from(groups).where(eq(groups.id, id)).for('update').limit(1);
      const [activeCountRow] = await tx
        .select({ value: count() })
        .from(enrollments)
        .where(and(eq(enrollments.groupId, id), eq(enrollments.status, 'active')));
      if (activeCountRow.value + newEmails.length > lockedGroup.maxCapacity) {
        throw new ApiError(409, `La lista excede el cupo máximo del grupo (${lockedGroup.maxCapacity} lugares).`);
      }
      for (const email of newEmails) {
        await tx
          .insert(enrollments)
          .values({ groupId: id, studentId: byEmail.get(email)!.id, status: 'active' })
          .onConflictDoNothing();
      }
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'enroll_import',
        actionType: 'INSERT',
        entityType: 'group',
        entityId: id,
        after: { added: newEmails.length, totalInFile: emails.length },
        request
      });
    });
    return { added: newEmails.length, existing: emails.length - newEmails.length };
  });

  app.get('/api/groups/:id/report.pdf', async (request, reply) => {
    const actor = await requireUser(request, ['admin', 'teacher']);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const { group, course, rows } = await groupData(id, actor);
    const pdf = await asPdf(doc => {
      doc.fillColor('#0B1F3A').fontSize(10).text('ZENITH RATING MANAGER · ENGLISH INFORMATICS INSTITUTE');
      doc.moveDown(0.7).fillColor('#0B1F3A').fontSize(21).text('Sábana Oficial de Calificaciones');
      doc.moveDown(0.35).fontSize(11).fillColor('#144C8E').text(`${course.name} (${course.code}) · ${group.name}`);
      doc.fillColor('#64748B').text(
        `${group.term} · ${group.status === 'published' ? 'Publicado' : 'En captura activa'} · ${rows.length} / ${group.maxCapacity} alumnos`
      );
      doc.moveDown(1.1);
      for (const row of rows) {
        if (doc.y > 735) doc.addPage();
        const avgDisplay = row.effectiveAverage == null ? 'Pendiente' : `${row.effectiveAverage.toFixed(2)} [${row.semaphoreCode} · ${row.semaphoreLabel}]`;
        doc.fillColor('#1E293B').fontSize(11).text(`${row.name} — ${avgDisplay} (${row.evaluatedPercentage}% evaluado)`);
        doc
          .fillColor('#64748B')
          .fontSize(9)
          .text(group.gradingItems.map(item => `${item.label} (${item.weight}%): ${row.scores[item.key]?.toFixed(2) ?? '—'}`).join('   ·   '), {
            width: 490
          });
        doc.moveDown(0.55);
      }
      doc.moveDown().fontSize(9).fillColor('#64748B').text('Escala 0.00–10.00 · Precisión académica en tiempo real · Zenith Rating Manager.');
    });
    reply.header('Content-Disposition', `attachment; filename="${fileName(course.code)}-${fileName(group.name)}.pdf"`);
    return reply.type('application/pdf').send(pdf);
  });

  app.get('/api/kardex/report.pdf', async (request, reply) => {
    const actor = await requireUser(request, ['student']);
    const [studentProfile] = await db.select().from(students).where(eq(students.userId, actor.id)).limit(1);
    const records = await db
      .select({
        enrollmentId: enrollments.id,
        groupName: groups.name,
        groupStatus: groups.status,
        term: groups.term,
        courseName: courses.name,
        code: courses.code,
        gradingItems: groups.gradingItems,
        passScore: groups.passScore,
        greenThreshold: groups.greenThreshold,
        publishedAt: groups.publishedAt
      })
      .from(enrollments)
      .innerJoin(groups, eq(enrollments.groupId, groups.id))
      .innerJoin(courses, eq(groups.courseId, courses.id))
      .where(eq(enrollments.studentId, actor.id));
    const gradeRows = records.length
      ? await db.select().from(grades).where(inArray(grades.enrollmentId, records.map(record => record.enrollmentId)))
      : [];
    const pdf = await asPdf(doc => {
      doc.fillColor('#0B1F3A').fontSize(10).text('ZENITH RATING MANAGER · ENGLISH INFORMATICS INSTITUTE');
      doc.moveDown(0.7).fillColor('#0B1F3A').fontSize(22).text('Kárdex Académico Digital');
      doc
        .moveDown(0.35)
        .fontSize(11)
        .fillColor('#144C8E')
        .text(`${actor.name} · Matrícula: ${studentProfile?.enrollmentNumber ?? `ZRM-26-${actor.id.slice(0, 6).toUpperCase()}`}`);
      doc
        .fillColor('#64748B')
        .text(`${actor.email} · Generado el ${new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(new Date())}`);
      doc.moveDown(1.3);
      if (!records.length) doc.text('Aún no hay materias registradas en tu Kárdex.');
      for (const record of records) {
        if (doc.y > 700) doc.addPage();
        const isPublished = record.groupStatus === 'published';
        const scores = Object.fromEntries(
          gradeRows
            .filter(grade => grade.enrollmentId === record.enrollmentId)
            .map(grade => {
              const rawVal = isPublished ? grade.publishedScore : (grade.publishedScore ?? grade.draftScore);
              return [grade.itemKey, rawVal == null ? null : Number(rawVal)];
            })
            .filter(([, val]) => val != null)
        ) as Record<string, number>;
        const progress = evaluateProgress(record.gradingItems, scores, {
          passScore: Number(record.passScore),
          greenThreshold: Number(record.greenThreshold ?? 8)
        });
        doc.fillColor('#0B1F3A').fontSize(13).text(`${record.courseName} · ${record.code}`);
        doc.fillColor('#64748B').fontSize(10).text(`${record.term} · ${record.groupName} (${isPublished ? 'Cerrado Oficial' : 'En curso en tiempo real'})`);
        doc
          .moveDown(0.35)
          .fontSize(10)
          .fillColor('#1E293B')
          .text(
            record.gradingItems.map(item => `${item.label} ${item.weight}%: ${scores[item.key]?.toFixed(2) ?? '—'}`).join('   ·   '),
            { width: 490 }
          );
        const semColor =
          progress.semaphore === 'green'
            ? '#1C8056'
            : progress.semaphore === 'amber'
              ? '#C27812'
              : progress.semaphore === 'red'
                ? '#B91C1C'
                : '#64748B';
        doc
          .moveDown(0.35)
          .fillColor(semColor)
          .fontSize(11)
          .text(
            `Promedio: ${progress.effectiveAverage?.toFixed(2) ?? '—'} (${progress.evaluatedPercentage}% evaluado) · Semáforo: [${progress.semaphoreCode}] ${progress.semaphoreLabel}`
          );
        doc.moveDown(1.2);
      }
      doc.fillColor('#64748B').fontSize(9).text('Kárdex emitido por Zenith Rating Manager · Precisión académica en tiempo real.');
    });
    reply.header('Content-Disposition', 'attachment; filename="kardex-zenith.pdf"');
    return reply.type('application/pdf').send(pdf);
  });
}
