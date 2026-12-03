export type GradingItem = { id?: string; key: string; label: string; weight: number };
export type SemaphoreColor = 'green' | 'amber' | 'red' | 'pending';
export type SemaphoreCode = 'OK' | 'AL' | 'RP' | 'PD';

export type UserRecord = {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  secondLastName?: string | null;
  email: string;
  phone?: string | null;
  role: 'admin' | 'teacher' | 'student';
  active: boolean;
  campusId?: string | null;
  campusName?: string | null;
  enrollmentNumber?: string | null;
  academicStatus?: 'enrolled' | 'graduated' | 'temporary_leave' | 'withdrawn' | null;
  birthDate?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  employeeNumber?: string | null;
  specialty?: string | null;
  title?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string;
};

export type Course = {
  id: string;
  name: string;
  code: string;
  level?: string;
  description: string;
  programId: string | null;
  gradingItems: GradingItem[];
  passScore: string;
  greenThreshold?: string;
};

export type Group = {
  id: string;
  name: string;
  term: string;
  periodId: string;
  periodStatus?: 'open' | 'closed';
  courseId: string;
  courseName?: string;
  courseCode?: string;
  teacherId: string;
  teacherName?: string;
  campusId: string | null;
  campusName?: string | null;
  maxCapacity?: number;
  enrolledCount?: number;
  availableSpots?: number;
  schedule?: string;
  classroom?: string;
  gradingItems: GradingItem[];
  passScore: string;
  greenThreshold?: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
};

export type AcademicPeriod = {
  id: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  active?: boolean;
  status: 'open' | 'closed';
  closedAt: string | null;
  createdAt: string;
};

export type GradeCorrection = {
  id: string;
  groupId: string;
  groupName: string;
  courseName: string;
  term: string;
  enrollmentId: string;
  itemKey: string;
  itemLabel: string;
  previousScore: string;
  proposedScore: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedBy: string;
  requestedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  studentName: string;
  teacherId: string;
};

export type Program = { id: string; name: string; description: string; active: boolean };
export type Campus = { id: string; name: string; city: string; address?: string };
export type Post = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  bodyHtml: string;
  imageUrl?: string | null;
  status?: 'draft' | 'published' | 'archived';
  published: boolean;
  viewCount?: number;
  createdAt: string;
  updatedAt: string;
  authorName: string;
  likeCount: number;
  liked: boolean;
  categories: { id: string; name: string; slug: string }[];
};

export const roleLabel = { admin: 'ADMINISTRADOR', teacher: 'DOCENTE', student: 'ESTUDIANTE' };
export const academicStatusLabel: Record<string, string> = {
  enrolled: 'Inscrito',
  graduated: 'Egresado',
  temporary_leave: 'Baja temporal',
  withdrawn: 'Baja definitiva'
};

export const formatDate = (value: string | Date | null | undefined) =>
  value
    ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(
        typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value)
      )
    : '—';

export const formatScore = (value: number | null | undefined) => (value == null ? '—' : Number(value).toFixed(2));

export function computeClientSemaphore(
  score: number | null | undefined,
  passScore = 6,
  greenThreshold = 8
): { color: SemaphoreColor; code: SemaphoreCode; label: string } {
  if (score == null || !Number.isFinite(score)) return { color: 'pending', code: 'PD', label: 'Pendiente' };
  if (score >= greenThreshold) return { color: 'green', code: 'OK', label: 'Acreditado' };
  if (score >= passScore) return { color: 'amber', code: 'AL', label: 'En riesgo' };
  return { color: 'red', code: 'RP', label: 'No acreditado' };
}
