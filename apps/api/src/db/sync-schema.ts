import { pool } from './index.js';

export async function syncErsSchema() {
  await pool.query(`
    DO $$ BEGIN
      CREATE TYPE enrollment_status AS ENUM ('active', 'withdrawn', 'completed');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE student_academic_status AS ENUM ('enrolled', 'graduated', 'temporary_leave', 'withdrawn');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE post_status AS ENUM ('draft', 'published', 'archived');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    DO $$ BEGIN
      CREATE TYPE audit_action_type AS ENUM ('INSERT', 'UPDATE', 'DELETE');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS roles (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code user_role NOT NULL,
      name text NOT NULL,
      description text NOT NULL DEFAULT ''
    );
    CREATE UNIQUE INDEX IF NOT EXISTS roles_code_unique ON roles(code);
    CREATE UNIQUE INDEX IF NOT EXISTS roles_name_unique ON roles(name);

    ALTER TABLE campuses ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT 'Por definir';

    ALTER TABLE users ADD COLUMN IF NOT EXISTS role_id uuid REFERENCES roles(id) ON DELETE SET NULL;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name text NOT NULL DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name text NOT NULL DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS second_last_name text;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
    CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);

    CREATE TABLE IF NOT EXISTS students (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      enrollment_number text NOT NULL,
      campus_id uuid REFERENCES campuses(id) ON DELETE SET NULL,
      birth_date date,
      enrollment_date date NOT NULL DEFAULT CURRENT_DATE,
      academic_status student_academic_status NOT NULL DEFAULT 'enrolled',
      guardian_name text,
      guardian_phone text
    );
    CREATE UNIQUE INDEX IF NOT EXISTS students_enrollment_number_unique ON students(enrollment_number);

    CREATE TABLE IF NOT EXISTS teachers (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      employee_number text NOT NULL,
      campus_id uuid REFERENCES campuses(id) ON DELETE SET NULL,
      specialty text NOT NULL DEFAULT 'Inglés e Informática',
      hire_date date NOT NULL DEFAULT CURRENT_DATE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS teachers_employee_number_unique ON teachers(employee_number);

    CREATE TABLE IF NOT EXISTS administrators (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL DEFAULT 'Coordinación de Control Escolar',
      campus_id uuid REFERENCES campuses(id) ON DELETE SET NULL
    );

    ALTER TABLE sessions ADD COLUMN IF NOT EXISTS source_ip inet;
    ALTER TABLE sessions ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

    ALTER TABLE courses ADD COLUMN IF NOT EXISTS level text NOT NULL DEFAULT 'General';
    ALTER TABLE courses ADD COLUMN IF NOT EXISTS green_threshold numeric(4,2) NOT NULL DEFAULT 8.00;

    ALTER TABLE academic_periods ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

    ALTER TABLE groups ADD COLUMN IF NOT EXISTS max_capacity integer NOT NULL DEFAULT 25;
    ALTER TABLE groups ADD COLUMN IF NOT EXISTS schedule text NOT NULL DEFAULT 'Lun–Vie 09:00–11:00';
    ALTER TABLE groups ADD COLUMN IF NOT EXISTS classroom text NOT NULL DEFAULT 'Aula A-1';
    ALTER TABLE groups ADD COLUMN IF NOT EXISTS green_threshold numeric(4,2) NOT NULL DEFAULT 8.00;

    ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS status enrollment_status NOT NULL DEFAULT 'active';
    CREATE INDEX IF NOT EXISTS enrollments_group_idx ON enrollments(group_id);

    CREATE TABLE IF NOT EXISTS evaluation_items (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      key text NOT NULL,
      name text NOT NULL,
      weight numeric(5,2) NOT NULL CHECK (weight > 0 AND weight <= 100),
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS evaluation_items_group_key_unique ON evaluation_items(group_id, key);
    CREATE INDEX IF NOT EXISTS evaluation_items_group_idx ON evaluation_items(group_id);

    ALTER TABLE grades ADD COLUMN IF NOT EXISTS evaluation_item_id uuid REFERENCES evaluation_items(id) ON DELETE SET NULL;
    ALTER TABLE grades ADD COLUMN IF NOT EXISTS notes text;
    ALTER TABLE grades ADD COLUMN IF NOT EXISTS captured_at timestamptz NOT NULL DEFAULT now();
    CREATE INDEX IF NOT EXISTS grades_enrollment_idx ON grades(enrollment_id);

    ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS action_type audit_action_type NOT NULL DEFAULT 'UPDATE';
    ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS source_ip inet;
    CREATE INDEX IF NOT EXISTS audit_created_idx ON audit_logs(created_at);

    ALTER TABLE categories ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';

    ALTER TABLE posts ADD COLUMN IF NOT EXISTS image_url text;
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS status post_status NOT NULL DEFAULT 'draft';
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0;
    ALTER TABLE posts ADD COLUMN IF NOT EXISTS published_at timestamptz;
    CREATE INDEX IF NOT EXISTS posts_status_idx ON posts(status);
    UPDATE posts SET status = CASE WHEN published THEN 'published'::post_status ELSE 'draft'::post_status END WHERE status = 'draft' AND published = true;

    ALTER TABLE post_likes ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
    CREATE INDEX IF NOT EXISTS post_likes_post_idx ON post_likes(post_id);
  `);
}
