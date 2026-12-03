import { boolean, check, date, index, inet, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

export type GradingItem = { id?: string; key: string; label: string; weight: number };

export const roleEnum = pgEnum('user_role', ['admin', 'teacher', 'student']);
export const groupStatusEnum = pgEnum('group_status', ['draft', 'published']);
export const periodStatusEnum = pgEnum('period_status', ['open', 'closed']);
export const correctionStatusEnum = pgEnum('correction_status', ['pending', 'approved', 'rejected']);
export const enrollmentStatusEnum = pgEnum('enrollment_status', ['active', 'withdrawn', 'completed']);
export const studentAcademicStatusEnum = pgEnum('student_academic_status', ['enrolled', 'graduated', 'temporary_leave', 'withdrawn']);
export const postStatusEnum = pgEnum('post_status', ['draft', 'published', 'archived']);
export const auditActionEnum = pgEnum('audit_action_type', ['INSERT', 'UPDATE', 'DELETE']);

// 1. Roles Catalog (Entity 1/18)
export const roles = pgTable('roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: roleEnum('code').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default('')
}, t => [uniqueIndex('roles_code_unique').on(t.code), uniqueIndex('roles_name_unique').on(t.name)]);

// 2. Campuses / Sedes (Entity 2/18)
export const campuses = pgTable('campuses', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  city: text('city').notNull(),
  address: text('address').notNull().default('Por definir')
});

// 3. Users Base Identity (Entity 3/18)
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  roleId: uuid('role_id').references(() => roles.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  firstName: text('first_name').notNull().default(''),
  lastName: text('last_name').notNull().default(''),
  secondLastName: text('second_last_name'),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  phone: text('phone'),
  role: roleEnum('role').notNull(),
  active: boolean('active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  uniqueIndex('users_email_unique').on(t.email),
  index('users_role_idx').on(t.role),
  check('users_email_format_chk', sql`${t.email} ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$'`)
]);

// 4. Students 1:1 Specialization (Entity 4/18)
export const students = pgTable('students', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  enrollmentNumber: text('enrollment_number').notNull(),
  campusId: uuid('campus_id').references(() => campuses.id, { onDelete: 'set null' }),
  birthDate: date('birth_date'),
  enrollmentDate: date('enrollment_date').notNull().defaultNow(),
  academicStatus: studentAcademicStatusEnum('academic_status').notNull().default('enrolled'),
  guardianName: text('guardian_name'),
  guardianPhone: text('guardian_phone')
}, t => [uniqueIndex('students_enrollment_number_unique').on(t.enrollmentNumber)]);

// 5. Teachers 1:1 Specialization (Entity 5/18)
export const teachers = pgTable('teachers', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  employeeNumber: text('employee_number').notNull(),
  campusId: uuid('campus_id').references(() => campuses.id, { onDelete: 'set null' }),
  specialty: text('specialty').notNull().default('Inglés e Informática'),
  hireDate: date('hire_date').notNull().defaultNow()
}, t => [uniqueIndex('teachers_employee_number_unique').on(t.employeeNumber)]);

// 6. Administrators 1:1 Specialization (Entity 6/18)
export const administrators = pgTable('administrators', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default('Coordinación de Control Escolar'),
  campusId: uuid('campus_id').references(() => campuses.id, { onDelete: 'set null' })
});

// 7. Revocable Sessions (Entity 7/18)
export const sessions = pgTable('sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull(),
  sourceIp: inet('source_ip'),
  active: boolean('active').notNull().default(true),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [uniqueIndex('sessions_token_hash_unique').on(t.tokenHash), index('sessions_user_idx').on(t.userId)]);

// Auxiliary: Academic Programs
export const programs = pgTable('programs', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  active: boolean('active').notNull().default(true)
});

// 8. Courses / Materias (Entity 8/18)
export const courses = pgTable('courses', {
  id: uuid('id').primaryKey().defaultRandom(),
  programId: uuid('program_id').references(() => programs.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  code: text('code').notNull(),
  level: text('level').notNull().default('General'),
  description: text('description').notNull().default(''),
  gradingItems: jsonb('grading_items').$type<GradingItem[]>().notNull(),
  passScore: numeric('pass_score', { precision: 4, scale: 2 }).notNull().default('6.00'),
  greenThreshold: numeric('green_threshold', { precision: 4, scale: 2 }).notNull().default('8.00'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [uniqueIndex('courses_code_unique').on(t.code)]);

// 9. Academic Periods (Entity 9/18)
export const academicPeriods = pgTable('academic_periods', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  startsOn: date('starts_on'),
  endsOn: date('ends_on'),
  active: boolean('active').notNull().default(true),
  status: periodStatusEnum('status').notNull().default('open'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  uniqueIndex('academic_periods_name_unique').on(t.name),
  check('academic_periods_dates_chk', sql`${t.startsOn} IS NULL OR ${t.endsOn} IS NULL OR ${t.endsOn} >= ${t.startsOn}`)
]);

// 10. Groups (Entity 10/18)
export const groups = pgTable('groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  courseId: uuid('course_id').notNull().references(() => courses.id, { onDelete: 'restrict' }),
  campusId: uuid('campus_id').references(() => campuses.id, { onDelete: 'set null' }),
  teacherId: uuid('teacher_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  term: text('term').notNull(),
  periodId: uuid('period_id').notNull().references(() => academicPeriods.id, { onDelete: 'restrict' }),
  maxCapacity: integer('max_capacity').notNull().default(25),
  schedule: text('schedule').notNull().default('Lun–Vie 09:00–11:00'),
  classroom: text('classroom').notNull().default('Aula A-1'),
  gradingItems: jsonb('grading_items').$type<GradingItem[]>().notNull(),
  passScore: numeric('pass_score', { precision: 4, scale: 2 }).notNull().default('6.00'),
  greenThreshold: numeric('green_threshold', { precision: 4, scale: 2 }).notNull().default('8.00'),
  status: groupStatusEnum('status').notNull().default('draft'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  index('groups_teacher_idx').on(t.teacherId),
  index('groups_course_idx').on(t.courseId),
  index('groups_period_idx').on(t.periodId),
  check('groups_max_capacity_chk', sql`${t.maxCapacity} > 0`)
]);

// 11. Enrollments / Inscripciones (Entity 11/18)
export const enrollments = pgTable('enrollments', {
  id: uuid('id').primaryKey().defaultRandom(),
  groupId: uuid('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  studentId: uuid('student_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: enrollmentStatusEnum('status').notNull().default('active'),
  enrolledAt: timestamp('enrolled_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  uniqueIndex('enrollments_group_student_unique').on(t.groupId, t.studentId),
  index('enrollments_student_idx').on(t.studentId),
  index('enrollments_group_idx').on(t.groupId)
]);

// 12. Evaluation Items / Rubros de Evaluación (Entity 12/18)
export const evaluationItems = pgTable('evaluation_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  groupId: uuid('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  name: text('name').notNull(),
  weight: numeric('weight', { precision: 5, scale: 2 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  uniqueIndex('evaluation_items_group_key_unique').on(t.groupId, t.key),
  index('evaluation_items_group_idx').on(t.groupId),
  check('evaluation_items_weight_chk', sql`${t.weight} > 0 AND ${t.weight} <= 100`)
]);

// 13. Grades / Calificaciones (Entity 13/18)
export const grades = pgTable('grades', {
  id: uuid('id').primaryKey().defaultRandom(),
  enrollmentId: uuid('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  evaluationItemId: uuid('evaluation_item_id').references(() => evaluationItems.id, { onDelete: 'set null' }),
  itemKey: text('item_key').notNull(),
  draftScore: numeric('draft_score', { precision: 4, scale: 2 }),
  publishedScore: numeric('published_score', { precision: 4, scale: 2 }),
  notes: text('notes'),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, t => [
  uniqueIndex('grades_enrollment_item_unique').on(t.enrollmentId, t.itemKey),
  index('grades_enrollment_idx').on(t.enrollmentId),
  check('grades_score_range', sql`(draft_score IS NULL OR (draft_score >= 0 AND draft_score <= 10)) AND (published_score IS NULL OR (published_score >= 0 AND published_score <= 10))`)
]);

// Auxiliary: Post-Publication Grade Corrections (Step 2 Verification Workflow)
export const gradeCorrections = pgTable('grade_corrections', {
  id: uuid('id').primaryKey().defaultRandom(),
  groupId: uuid('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  enrollmentId: uuid('enrollment_id').notNull().references(() => enrollments.id, { onDelete: 'cascade' }),
  itemKey: text('item_key').notNull(),
  previousScore: numeric('previous_score', { precision: 4, scale: 2 }).notNull(),
  proposedScore: numeric('proposed_score', { precision: 4, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  status: correctionStatusEnum('status').notNull().default('pending'),
  requestedBy: uuid('requested_by').notNull().references(() => users.id, { onDelete: 'restrict' }),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewNote: text('review_note'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true })
}, t => [
  index('corrections_group_idx').on(t.groupId),
  uniqueIndex('corrections_one_pending_idx').on(t.enrollmentId, t.itemKey).where(sql`${t.status} = 'pending'`)
]);

// 14. Audit Logs / Auditoría de Cambios (Entity 14/18)
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  actionType: auditActionEnum('action_type').notNull().default('UPDATE'),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  before: jsonb('before'),
  after: jsonb('after'),
  sourceIp: inet('source_ip'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [index('audit_entity_idx').on(t.entityType, t.entityId), index('audit_created_idx').on(t.createdAt)]);

// 15. Categories / Categorías (Entity 15/18)
export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull().default('')
}, t => [uniqueIndex('categories_slug_unique').on(t.slug)]);

// 16. Posts / Publicaciones (Entity 16/18)
export const posts = pgTable('posts', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  excerpt: text('excerpt').notNull().default(''),
  bodyHtml: text('body_html').notNull(),
  imageUrl: text('image_url'),
  status: postStatusEnum('status').notNull().default('draft'),
  published: boolean('published').notNull().default(false),
  viewCount: integer('view_count').notNull().default(0),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, t => [uniqueIndex('posts_slug_unique').on(t.slug), index('posts_status_idx').on(t.status)]);

// 17. Post Categories M:N (Entity 17/18)
export const postCategories = pgTable('post_categories', {
  postId: uuid('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
  categoryId: uuid('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' })
}, t => [primaryKey({ columns: [t.postId, t.categoryId] })]);

// 18. Post Likes (Entity 18/18)
export const postLikes = pgTable('post_likes', {
  postId: uuid('post_id').notNull().references(() => posts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, t => [primaryKey({ columns: [t.postId, t.userId] }), index('post_likes_post_idx').on(t.postId)]);

// Auxiliary: Public Contact & Admissions Inquiries
export const inquiries = pgTable('inquiries', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  message: text('message').notNull(),
  kind: text('kind').notNull().default('contact'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

// Typed Drizzle Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  roleCatalog: one(roles, { fields: [users.roleId], references: [roles.id] }),
  studentProfile: one(students, { fields: [users.id], references: [students.userId] }),
  teacherProfile: one(teachers, { fields: [users.id], references: [teachers.userId] }),
  administratorProfile: one(administrators, { fields: [users.id], references: [administrators.userId] }),
  sessions: many(sessions),
  posts: many(posts),
  likes: many(postLikes),
  auditLogs: many(auditLogs)
}));

export const groupsRelations = relations(groups, ({ one, many }) => ({
  course: one(courses, { fields: [groups.courseId], references: [courses.id] }),
  period: one(academicPeriods, { fields: [groups.periodId], references: [academicPeriods.id] }),
  teacher: one(users, { fields: [groups.teacherId], references: [users.id] }),
  campus: one(campuses, { fields: [groups.campusId], references: [campuses.id] }),
  enrollments: many(enrollments),
  evaluationItems: many(evaluationItems)
}));

export const enrollmentsRelations = relations(enrollments, ({ one, many }) => ({
  student: one(users, { fields: [enrollments.studentId], references: [users.id] }),
  group: one(groups, { fields: [enrollments.groupId], references: [groups.id] }),
  grades: many(grades)
}));
