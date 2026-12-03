import 'dotenv/config';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { db, pool } from './db/index.js';
import { academicPeriods, campuses, categories, courses, enrollments, evaluationItems, grades, groups, posts, programs, roles, users } from './db/schema.js';
import { syncErsSchema } from './db/sync-schema.js';
import { ensureRoleAndProfile, splitFullName } from './lib/http.js';

await syncErsSchema();

// 1. Seed Canonical Roles (ERS Section 4)
for (const r of [
  { code: 'admin' as const, name: 'Administrador', description: 'Gestión de matrícula, publicaciones y auditoría' },
  { code: 'teacher' as const, name: 'Docente', description: 'Captura de calificaciones y gestión de grupos' },
  { code: 'student' as const, name: 'Estudiante', description: 'Consulta de Kárdex e interacción con publicaciones' }
]) {
  await db.insert(roles).values(r).onConflictDoNothing();
}

// 2. Seed Canonical Campuses / Sedes (Apizaco & Puebla)
for (const campus of [
  { name: 'Apizaco', city: 'Apizaco, Tlaxcala', address: 'Av. 16 de Septiembre · Centro, Apizaco, Tlax.' },
  { name: 'Puebla', city: 'Puebla, Puebla', address: 'Av. Juárez · Zona Esmeralda, Puebla, Pue.' }
]) {
  const found = await db.select().from(campuses).where(eq(campuses.name, campus.name)).limit(1);
  if (!found.length) await db.insert(campuses).values(campus);
}
const allCampuses = await db.select().from(campuses);
const defaultCampusId = allCampuses[0]?.id ?? null;

// 3. Seed Admin Account + 1:1 Profile
const email = process.env.ADMIN_EMAIL?.toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password === 'change-me-before-production' || password.length < 12) {
  throw new Error('Configura ADMIN_EMAIL y una ADMIN_PASSWORD de al menos 12 caracteres antes de crear el administrador.');
}
let [adminUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);
if (!adminUser) {
  const parts = splitFullName('Coordinación Control Escolar');
  [adminUser] = await db
    .insert(users)
    .values({
      name: 'Coordinación Control Escolar',
      firstName: parts.firstName,
      lastName: parts.lastName,
      secondLastName: parts.secondLastName,
      email,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      role: 'admin'
    })
    .returning();
  console.log(`Administrador creado: ${email}`);
} else {
  console.log(`El administrador ya existe: ${email}`);
}

// Backfill 1:1 profiles for all existing users
const allUsers = await db.select().from(users);
for (const u of allUsers) {
  await ensureRoleAndProfile(db, { id: u.id, role: u.role }, { campusId: defaultCampusId });
}

// 3b. Seed Demo Teacher & Student Accounts for Immediate Interactive Testing
const demoPasswordHash = await argon2.hash(password, { type: argon2.argon2id });
let [demoTeacher] = await db.select().from(users).where(eq(users.email, 'docente@englishinformatics.local')).limit(1);
if (!demoTeacher) {
  [demoTeacher] = await db
    .insert(users)
    .values({
      name: 'Mtro. Ricardo Vargas',
      firstName: 'Ricardo',
      lastName: 'Vargas',
      email: 'docente@englishinformatics.local',
      phone: '241 118 4500',
      passwordHash: demoPasswordHash,
      role: 'teacher'
    })
    .returning();
  await ensureRoleAndProfile(
    db,
    { id: demoTeacher.id, role: 'teacher' },
    { campusId: defaultCampusId, employeeNumber: 'EMP-26-0101', specialty: 'Certificación Cambridge B2/C1' }
  );
}

let [demoStudent] = await db.select().from(users).where(eq(users.email, 'alumno@englishinformatics.local')).limit(1);
if (!demoStudent) {
  [demoStudent] = await db
    .insert(users)
    .values({
      name: 'Valeria Méndez Torres',
      firstName: 'Valeria',
      lastName: 'Méndez',
      secondLastName: 'Torres',
      email: 'alumno@englishinformatics.local',
      phone: '241 129 8821',
      passwordHash: demoPasswordHash,
      role: 'student'
    })
    .returning();
  await ensureRoleAndProfile(
    db,
    { id: demoStudent.id, role: 'student' },
    {
      campusId: defaultCampusId,
      enrollmentNumber: 'ZRM-2601',
      academicStatus: 'enrolled',
      guardianName: 'Laura Torres',
      guardianPhone: '241 129 0000'
    }
  );
}

// 4. Seed Academic Programs (Inglés & Cómputo)
for (const prog of [
  { name: 'Inglés', description: 'Programa de dominio comunicativo y técnico del idioma inglés (A1–C1).' },
  { name: 'Informática y Cómputo', description: 'Formación técnica en ofimática, redes, desarrollo y sistemas digitales.' }
]) {
  const found = await db.select().from(programs).where(eq(programs.name, prog.name)).limit(1);
  if (!found.length) await db.insert(programs).values(prog);
}
const [englishProg] = await db.select().from(programs).where(eq(programs.name, 'Inglés')).limit(1);
const [itProg] = await db.select().from(programs).where(eq(programs.name, 'Informática y Cómputo')).limit(1);

// 5. Seed Base Courses with Configurable Semaphore Thresholds (Default: >=8.0 Green, 6.0-7.99 Amber, <6.0 Red)
for (const c of [
  {
    name: 'Inglés Técnico Intermedio B2',
    code: 'ING-B2',
    level: 'Intermedio B2',
    description: 'Comunicación oral y escrita aplicada a entornos académicos y tecnológicos.',
    programId: englishProg?.id ?? null,
    gradingItems: [
      { key: 'parcial_1', label: 'Parcial 1', weight: 30 },
      { key: 'parcial_2', label: 'Parcial 2', weight: 30 },
      { key: 'proyecto_final', label: 'Proyecto Final', weight: 40 }
    ],
    passScore: '6.00',
    greenThreshold: '8.00'
  },
  {
    name: 'Fundamentos de Algoritmos y Bases de Datos',
    code: 'INF-101',
    level: 'Tronco Técnico',
    description: 'Estructuras lógicas, modelado relacional y consultas estructuradas.',
    programId: itProg?.id ?? null,
    gradingItems: [
      { key: 'practicas', label: 'Prácticas de Laboratorio', weight: 40 },
      { key: 'examen', label: 'Evaluación Teórica', weight: 30 },
      { key: 'integrador', label: 'Proyecto Integrador', weight: 30 }
    ],
    passScore: '6.00',
    greenThreshold: '8.00'
  }
]) {
  const found = await db.select().from(courses).where(eq(courses.code, c.code)).limit(1);
  if (!found.length) {
    await db.insert(courses).values({ ...c, createdBy: adminUser.id });
  }
}

// 6. Seed Default Open Academic Period
const existingPeriods = await db.select().from(academicPeriods).limit(1);
if (!existingPeriods.length) {
  await db.insert(academicPeriods).values({
    name: 'Primavera 2026',
    startsOn: '2026-01-15',
    endsOn: '2026-06-30',
    active: true,
    status: 'open'
  });
}

// Backfill relational evaluation_items for any existing groups
const allGroups = await db.select().from(groups);
if (!allGroups.length && demoTeacher && demoStudent) {
  const [b2Course] = await db.select().from(courses).where(eq(courses.code, 'ING-B2')).limit(1);
  const [openPeriod] = await db.select().from(academicPeriods).where(eq(academicPeriods.status, 'open')).limit(1);
  if (b2Course && openPeriod) {
    const [demoGroup] = await db
      .insert(groups)
      .values({
        courseId: b2Course.id,
        campusId: defaultCampusId,
        teacherId: demoTeacher.id,
        name: 'GPO-B2-A · Matutino',
        term: openPeriod.name,
        periodId: openPeriod.id,
        maxCapacity: 25,
        schedule: 'Lun–Vie 09:00–11:00',
        classroom: 'Aula A-1 (Apizaco)',
        gradingItems: b2Course.gradingItems,
        passScore: '6.00',
        greenThreshold: '8.00',
        status: 'draft'
      })
      .returning();
    const [demoEnrollment] = await db
      .insert(enrollments)
      .values({ groupId: demoGroup.id, studentId: demoStudent.id, status: 'active' })
      .returning();
    await db
      .insert(grades)
      .values([
        { enrollmentId: demoEnrollment.id, itemKey: 'parcial_1', draftScore: '9.20', updatedBy: demoTeacher.id },
        { enrollmentId: demoEnrollment.id, itemKey: 'parcial_2', draftScore: '8.80', updatedBy: demoTeacher.id }
      ])
      .onConflictDoNothing();
  }
}

for (const grp of await db.select().from(groups)) {
  for (let i = 0; i < grp.gradingItems.length; i++) {
    const item = grp.gradingItems[i];
    await db
      .insert(evaluationItems)
      .values({
        groupId: grp.id,
        key: item.key,
        name: item.label,
        weight: Number(item.weight).toFixed(2),
        sortOrder: i
      })
      .onConflictDoNothing();
  }
}

// 7. Seed Institutional Categories & Welcome Post
for (const category of [
  { name: 'Noticias', slug: 'noticias', description: 'Comunicados oficiales de English Informatics Institute' },
  { name: 'Eventos', slug: 'eventos', description: 'Calendario de actividades, certificaciones y talleres' },
  { name: 'Recursos', slug: 'recursos', description: 'Guías académicas y material de apoyo estudiantil' }
]) {
  const found = await db.select().from(categories).where(eq(categories.slug, category.slug)).limit(1);
  if (!found.length) await db.insert(categories).values(category);
}

const existingPosts = await db.select().from(posts).limit(1);
if (!existingPosts.length) {
  await db.insert(posts).values({
    title: 'Apertura de Plataforma Zenith Rating Manager (ZRM)',
    slug: 'apertura-de-plataforma-zenith-rating-manager-zrm',
    excerpt: 'Consulta tu Kárdex en tiempo real con semáforo académico y desglose ponderado desde móvil o escritorio.',
    bodyHtml:
      '<p>English Informatics Institute presenta <strong>Zenith Rating Manager (ZRM)</strong> para los planteles de Apizaco y Puebla.</p><p>Los alumnos pueden consultar su Kárdex en tiempo real con semáforo de rendimiento y porcentaje evaluado, mientras que el cuerpo docente dispone de la Sábana Digital con verificación en dos pasos y trazabilidad completa.</p>',
    status: 'published',
    published: true,
    publishedAt: new Date(),
    authorId: adminUser.id
  });
}

await pool.end();
