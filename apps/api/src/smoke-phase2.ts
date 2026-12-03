import 'dotenv/config';
import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { eq, inArray } from 'drizzle-orm';
import { db, pool } from './db/index.js';
import { academicPeriods, auditLogs, courses, enrollments, grades, groups, posts, users } from './db/schema.js';

const base = `http://localhost:${process.env.API_PORT ?? 4000}`;
if (process.env.NODE_ENV === 'production') throw new Error('El smoke test solo se ejecuta en desarrollo local.');
const password = crypto.randomBytes(18).toString('base64url');
const suffix = Date.now().toString(36);
const ids: {
  teacher?: string;
  student?: string;
  student2?: string;
  period?: string;
  group?: string;
  enrollment?: string;
  correction?: string;
  post?: string;
  gradeIds: string[];
} = { gradeIds: [] };

async function call(path: string, cookie: string, method = 'GET', body?: unknown, expected = 200) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (response.status !== expected) {
    throw new Error(`${method} ${path}: expected ${expected}, got ${response.status} ${await response.text()}`);
  }
  if (response.headers.get('content-type')?.includes('application/json')) return response.json();
  return response;
}
async function login(email: string, pass: string) {
  const response = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: pass })
  });
  if (!response.ok) throw new Error(`Login failed: ${response.status}`);
  return response.headers.get('set-cookie')!.split(';')[0];
}
function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

try {
  assert(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD, 'Missing local admin credentials');
  const admin = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  const teacherEmail = `smoke-teacher-${suffix}@example.test`;
  const studentEmail = `smoke-student-${suffix}@example.test`;
  const student2Email = `smoke-student2-${suffix}@example.test`;

  // 1. Test 1:1 User Creation (RF-02)
  ids.teacher = (
    await call('/api/v1/admin/usuarios', admin, 'POST', {
      name: 'Docente QA',
      email: teacherEmail,
      password,
      role: 'teacher',
      employeeNumber: `EMP-QA-${suffix}`.toUpperCase(),
      specialty: 'Certificación Cambridge'
    })
  ).user.id;
  ids.student = (
    await call('/api/users', admin, 'POST', {
      name: 'Alumno QA',
      email: studentEmail,
      password,
      role: 'student',
      enrollmentNumber: `ZRM-QA-${suffix}`.toUpperCase(),
      guardianName: 'Tutor QA'
    })
  ).user.id;
  ids.student2 = (
    await call('/api/users', admin, 'POST', {
      name: 'Alumno Cupo QA',
      email: student2Email,
      password,
      role: 'student'
    })
  ).user.id;

  const teacher = await login(teacherEmail, password);
  const student = await login(studentEmail, password);

  // Verify 1:1 profile on /api/v1/auth/me
  const studentMe = await call('/api/v1/auth/me', student);
  assert(studentMe.user.specialization?.enrollmentNumber === `ZRM-QA-${suffix}`.toUpperCase(), '1:1 student specialization missing');

  await call('/api/users', teacher, 'GET', undefined, 403);
  const course = (await db.select().from(courses).limit(1))[0];
  assert(course, 'No course seeded');

  ids.period = (await call('/api/periods', admin, 'POST', { name: `Prueba ${suffix}`, startsOn: '2026-01-01', endsOn: '2026-06-30' })).period.id;

  // Create group with maxCapacity = 1 to verify RF-03 (409 Conflict when full)
  ids.group = (
    await call('/api/groups', admin, 'POST', {
      name: `Grupo QA ${suffix}`,
      courseId: course.id,
      teacherId: ids.teacher,
      periodId: ids.period,
      maxCapacity: 1
    })
  ).group.id;

  // Verify RF-04: adding a rubric that exceeds 100% returns 422
  await call(`/api/v1/docente/grupos/${ids.group}/rubros`, teacher, 'POST', { name: 'Extra 30%', weight: 30 }, 422);

  await call(`/api/periods/${ids.period}/close`, admin, 'POST', { confirm: true }, 409);

  // Roster template & import
  const roster = await call(`/api/groups/${ids.group}/roster.xlsx`, admin);
  const rosterBook = new ExcelJS.Workbook();
  await rosterBook.xlsx.load(Buffer.from(await roster.arrayBuffer()) as unknown as Parameters<typeof rosterBook.xlsx.load>[0]);
  rosterBook.getWorksheet('Inscripciones')!.getCell('A4').value = `missing-${suffix}@example.test`;
  await call(
    `/api/groups/${ids.group}/import-roster.xlsx`,
    admin,
    'POST',
    { base64: Buffer.from(await rosterBook.xlsx.writeBuffer()).toString('base64') },
    422
  );
  rosterBook.getWorksheet('Inscripciones')!.getCell('A4').value = studentEmail;
  const rosterBase64 = Buffer.from(await rosterBook.xlsx.writeBuffer()).toString('base64');
  const importedRoster = await call(`/api/groups/${ids.group}/import-roster.xlsx`, admin, 'POST', { base64: rosterBase64 });
  assert(importedRoster.added === 1, 'Roster import did not add student');

  // Verify RF-03: enrolling a 2nd student into a maxCapacity=1 group returns 409 Conflict
  await call(`/api/groups/${ids.group}/enroll`, admin, 'POST', { studentId: ids.student2 }, 409);

  const enrollmentId = (await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.groupId, ids.group!))).at(0)?.id;
  assert(enrollmentId, 'Imported enrollment missing');
  await call(`/api/groups/${ids.group}/gradebook`, student, 'GET', undefined, 403);
  ids.enrollment = enrollmentId;

  // Verify RF-05 & RF-06: Batch grade capture with two-step verification updates real-time Kárdex & Semaphore!
  await call(
    `/api/v1/docente/grupos/${ids.group}/calificaciones`,
    teacher,
    'PUT',
    {
      verified: true,
      verificationStep: 2,
      entries: [{ enrollmentId, itemKey: course.gradingItems[0].key, score: -3 }]
    },
    400
  );
  await call(`/api/v1/docente/grupos/${ids.group}/calificaciones`, teacher, 'PUT', {
    verified: true,
    verificationStep: 2,
    entries: [{ enrollmentId, itemKey: course.gradingItems[0].key, score: 9.5 }]
  });
  const liveKardex = await call('/api/v1/estudiante/kardex', student);
  assert(liveKardex.records[0].evaluatedPercentage === course.gradingItems[0].weight, 'Real-time partial evaluatedPercentage mismatch');
  assert(liveKardex.records[0].partialAverage === 9.5, 'Real-time partialAverage mismatch');
  assert(liveKardex.records[0].semaphore === 'green' && liveKardex.records[0].semaphoreCode === 'OK', 'Real-time semaphore mismatch');

  // Excel grade export & import
  const exported = await call(`/api/groups/${ids.group}/export.xlsx`, teacher);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await exported.arrayBuffer()) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.getWorksheet('Calificaciones')!;
  sheet.getCell('C5').value = { formula: '1+1', result: 2 };
  await call(
    `/api/groups/${ids.group}/import.xlsx`,
    teacher,
    'POST',
    { base64: Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64') },
    422
  );
  course.gradingItems.forEach((_, index) => {
    sheet.getCell(5, index + 3).value = 8.15;
  });
  const base64 = Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64');
  await call(`/api/groups/${ids.group}/import.xlsx`, teacher, 'POST', { base64 });
  const book = await call(`/api/groups/${ids.group}/gradebook`, teacher);
  assert(book.students[0].draftAverage === 8.15, 'Imported grade average mismatch');

  // Publish & Post-Publication Correction Workflow
  await call(`/api/groups/${ids.group}/publish`, teacher, 'POST', { confirm: true });
  await call(`/api/groups/${ids.group}/grades/${enrollmentId}`, teacher, 'PUT', { itemKey: course.gradingItems[0].key, score: 9 }, 409);
  ids.correction = (
    await call(`/api/groups/${ids.group}/corrections`, teacher, 'POST', {
      enrollmentId,
      itemKey: course.gradingItems[0].key,
      proposedScore: 9,
      reason: 'La evaluación fue revisada y corresponde una nota mayor.'
    })
  ).correction.id;
  await call(`/api/periods/${ids.period}/close`, admin, 'POST', { confirm: true }, 409);
  const before = await call('/api/kardex', student);
  assert(before.records[0].scores[course.gradingItems[0].key] === 8.15, 'Pending correction leaked to student');
  await call(`/api/corrections/${ids.correction}/review`, admin, 'POST', { decision: 'approved', note: 'Evidencia verificada.' });
  await call(`/api/corrections/${ids.correction}/review`, admin, 'POST', { decision: 'approved', note: '' }, 409);
  const after = await call('/api/kardex', student);
  assert(after.records[0].scores[course.gradingItems[0].key] === 9, 'Approved correction not visible to student');
  const pdf = await call('/api/kardex/report.pdf', student);
  assert((await pdf.arrayBuffer()).byteLength > 1000, 'Empty student PDF');
  await call(`/api/periods/${ids.period}/close`, admin, 'POST', { confirm: true });
  await call(
    `/api/groups/${ids.group}/corrections`,
    teacher,
    'POST',
    { enrollmentId, itemKey: course.gradingItems[1].key, proposedScore: 9, reason: 'Intento de cambio durante un periodo cerrado.' },
    409
  );

  // Verify RF-07 (CMS viewCount & idempotent like toggle) & RF-08 (Audit JSONB + sourceIp)
  const postCreated = await call('/api/v1/admin/publicaciones', admin, 'POST', {
    title: `Comunicado QA ${suffix}`,
    excerpt: 'Resumen QA',
    bodyHtml: '<p>Contenido sanitizado QA</p>',
    status: 'published',
    published: true
  });
  ids.post = postCreated.post.id;
  const postDetail = await call(`/api/v1/public/publicaciones/${ids.post}`, '');
  assert(postDetail.post.viewCount >= 1, 'View count did not increment');
  const like1 = await call(`/api/v1/publicaciones/${ids.post}/like`, student, 'POST', {});
  assert(like1.liked === true && like1.likeCount === 1, 'First like toggle failed');
  const like2 = await call(`/api/v1/publicaciones/${ids.post}/like`, student, 'POST', {});
  assert(like2.liked === false && like2.likeCount === 0, 'Second like toggle failed');

  const auditRes = await call('/api/v1/admin/auditoria?entityType=grade', admin);
  assert(auditRes.events.length > 0 && auditRes.events[0].sourceIp, 'Audit log missing sourceIp');

  console.log('ERS + Phase 2 workflow smoke passed: 1:1 users, capacity 409, rubric <=100%, batch 2-step verification, real-time Kárdex semaphore, Excel/PDF, correction, CMS views/likes, JSONB+IP audit.');
} finally {
  if (ids.post) await db.delete(posts).where(eq(posts.id, ids.post));
  if (ids.enrollment) ids.gradeIds = (await db.select({ id: grades.id }).from(grades).where(eq(grades.enrollmentId, ids.enrollment))).map(row => row.id);
  if (ids.group) await db.delete(groups).where(eq(groups.id, ids.group));
  if (ids.period) await db.delete(academicPeriods).where(eq(academicPeriods.id, ids.period));
  const userIds = [ids.teacher, ids.student, ids.student2].filter((id): id is string => Boolean(id));
  if (userIds.length) {
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
  }
  const entityIds = [ids.teacher, ids.student, ids.student2, ids.period, ids.group, ids.enrollment, ids.correction, ids.post, ...ids.gradeIds].filter(
    (id): id is string => Boolean(id)
  );
  if (entityIds.length) await db.delete(auditLogs).where(inArray(auditLogs.entityId, entityIds));
  await pool.end();
}
