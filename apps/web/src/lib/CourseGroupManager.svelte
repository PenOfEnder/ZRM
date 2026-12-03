<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowRight, Plus, Users } from 'lucide-svelte';
  import { api, post } from './api';
  import GradingEditor from './GradingEditor.svelte';
  import type { AcademicPeriod, Campus, Course, GradingItem, Group, Program, UserRecord } from './types';
  export let isAdmin = false;
  let courses: Course[] = [];
  let groups: Group[] = [];
  let teachers: UserRecord[] = [];
  let programs: Program[] = [];
  let campuses: Campus[] = [];
  let periods: AcademicPeriod[] = [];

  let courseName = '';
  let courseCode = '';
  let courseLevel = 'Intermedio B2';
  let courseDescription = '';
  let programId = '';
  let coursePassScore = 6;
  let courseGreenThreshold = 8;
  let courseItems: GradingItem[] = [
    { key: 'parcial_1', label: 'Parcial 1', weight: 30 },
    { key: 'parcial_2', label: 'Parcial 2', weight: 30 },
    { key: 'proyecto_final', label: 'Proyecto Final', weight: 40 }
  ];

  let groupName = '';
  let periodId = '';
  let courseId = '';
  let teacherId = '';
  let campusId = '';
  let maxCapacity = 25;
  let schedule = 'Lun–Vie 09:00–11:00';
  let classroom = 'Aula A-1';
  let groupPassScore = 6;
  let groupGreenThreshold = 8;
  let override = false;
  let groupItems: GradingItem[] = [];
  let busy = false;
  let error = '';
  let success = '';
  let showCourseForm = false;
  let showGroupForm = false;

  async function load() {
    const results = await Promise.all([
      api<{ courses: Course[] }>('/api/courses'),
      api<{ groups: Group[] }>('/api/groups'),
      api<{ programs: Program[] }>('/api/programs'),
      api<{ campuses: Campus[] }>('/api/campuses'),
      api<{ periods: AcademicPeriod[] }>('/api/periods'),
      isAdmin ? api<{ users: UserRecord[] }>('/api/users?role=teacher') : Promise.resolve({ users: [] })
    ]);
    courses = results[0].courses;
    groups = results[1].groups;
    programs = results[2].programs;
    campuses = results[3].campuses;
    periods = results[4].periods;
    teachers = results[5].users;
    if (!campusId && campuses[0]) campusId = campuses[0].id;
  }

  onMount(() => {
    load().catch(e => (error = e.message));
  });

  $: selectedCourse = courses.find(x => x.id === courseId);
  function selectCourse(id: string) {
    courseId = id;
    const course = courses.find(x => x.id === id);
    if (course) {
      groupPassScore = Number(course.passScore);
      groupGreenThreshold = Number(course.greenThreshold ?? 8);
      groupItems = course.gradingItems.map(x => ({ ...x }));
    }
  }

  async function createCourse() {
    busy = true;
    error = '';
    success = '';
    try {
      await post('/api/courses', {
        name: courseName,
        code: courseCode,
        level: courseLevel,
        description: courseDescription,
        programId: programId || null,
        gradingItems: courseItems,
        passScore: Number(coursePassScore),
        greenThreshold: Number(courseGreenThreshold)
      });
      courseName = '';
      courseCode = '';
      courseDescription = '';
      showCourseForm = false;
      success = 'Materia creada con sus rubros y umbrales de semáforo.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo crear la materia.';
    } finally {
      busy = false;
    }
  }

  async function createGroup() {
    busy = true;
    error = '';
    success = '';
    try {
      await post('/api/groups', {
        name: groupName,
        periodId,
        courseId,
        campusId: campusId || null,
        maxCapacity: Number(maxCapacity),
        schedule,
        classroom,
        ...(isAdmin ? { teacherId } : {}),
        ...(override
          ? {
              gradingItems: groupItems,
              passScore: Number(groupPassScore),
              greenThreshold: Number(groupGreenThreshold)
            }
          : {})
      });
      groupName = '';
      periodId = '';
      showGroupForm = false;
      success = 'Grupo creado con rubros relacionales y control de cupo.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo crear el grupo.';
    } finally {
      busy = false;
    }
  }
</script>

{#if error}<div class="notice error" role="alert" style="margin-bottom: 1rem;">{error}</div>{/if}
{#if success}<div class="notice success" role="status" style="margin-bottom: 1rem;">{success}</div>{/if}

<div class="manager-heading">
  <div>
    <h2 class="h2">Catálogo de Materias y Umbrales de Semáforo</h2>
    <p class="muted small">Configura ponderaciones base y umbrales del semáforo Kárdex por materia (predeterminado: Verde ≥ 8.0, Ámbar ≥ 6.0).</p>
  </div>
  <button class="button primary" on:click={() => { showCourseForm = !showCourseForm; showGroupForm = false; }}>
    <Plus size={16} /> Nueva materia
  </button>
</div>

{#if showCourseForm}
  <form class="card manager-form" on:submit|preventDefault={createCourse}>
    <h3 class="h3">Registrar materia</h3>
    <div class="form-grid">
      <label class="field">
        Nombre de la materia
        <input class="input" bind:value={courseName} required placeholder="Inglés Técnico B2" />
      </label>
      <label class="field">
        Código
        <input class="input font-mono" bind:value={courseCode} required placeholder="ING-B2" />
      </label>
      <label class="field">
        Nivel / Módulo
        <input class="input" bind:value={courseLevel} required placeholder="Intermedio B2" />
      </label>
      <label class="field">
        Programa académico
        <select class="select" bind:value={programId}>
          <option value="">General</option>
          {#each programs as program}<option value={program.id}>{program.name}</option>{/each}
        </select>
      </label>
      <label class="field">
        Umbral Ámbar / Nota mínima aprobatoria (0–10)
        <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={coursePassScore} required />
      </label>
      <label class="field">
        Umbral Verde / Acreditación destacada (0–10)
        <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={courseGreenThreshold} required />
      </label>
      <label class="field full">
        Descripción académica
        <textarea class="textarea" bind:value={courseDescription} placeholder="Objetivos y alcance de la materia"></textarea>
      </label>
      <div class="full">
        <GradingEditor bind:items={courseItems} />
      </div>
    </div>
    <div class="form-actions">
      <button class="button" type="button" on:click={() => (showCourseForm = false)}>Cancelar</button>
      <button
        class="button primary"
        type="submit"
        disabled={busy || courseItems.reduce((sum, x) => sum + Number(x.weight), 0) > 100}
      >
        Guardar materia
      </button>
    </div>
  </form>
{/if}

{#if courses.length}
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th>Materia</th>
          <th>Código</th>
          <th>Rubros base</th>
          <th>Semáforo (Ámbar / Verde)</th>
        </tr>
      </thead>
      <tbody>
        {#each courses as course}
          <tr>
            <td>
              <strong>{course.name}</strong>
              {#if course.level}<br /><span class="small muted">{course.level}</span>{/if}
            </td>
            <td class="font-mono">{course.code}</td>
            <td>{course.gradingItems.map(x => `${x.label} (${x.weight}%)`).join(' · ')}</td>
            <td class="font-mono">
              <span class="badge amber">≥ {Number(course.passScore).toFixed(1)} AL</span>
              <span class="badge green" style="margin-left: .35rem;">≥ {Number(course.greenThreshold ?? 8).toFixed(1)} OK</span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="card empty">
    <strong>Aún no hay materias registradas.</strong>
    Crea la primera para abrir grupos y configurar sus rubros de evaluación.
  </div>
{/if}

<div class="manager-heading" style="margin-top: 2.5rem;">
  <div>
    <h2 class="h2">Grupos Académicos y Control de Cupo</h2>
    <p class="muted small">Asigna materia, periodo, plantel (Apizaco / Puebla), docente titular, horario, aula y cupo máximo.</p>
  </div>
  <button
    class="button primary"
    on:click={() => { showGroupForm = !showGroupForm; showCourseForm = false; }}
    disabled={!courses.length || !periods.some(x => x.status === 'open')}
  >
    <Plus size={16} /> Nuevo grupo
  </button>
</div>

{#if !periods.some(x => x.status === 'open')}
  <div class="notice error" style="margin-bottom: 1rem;">
    No hay periodos abiertos. {#if isAdmin}<a href="/app/admin/academics">Crea o reabre uno arriba</a>.{:else}Solicita a control escolar que abra un periodo.{/if}
  </div>
{/if}

{#if showGroupForm}
  <form class="card manager-form" on:submit|preventDefault={createGroup}>
    <h3 class="h3">Abrir grupo en periodo vigente</h3>
    <div class="form-grid">
      <label class="field">
        Materia
        <select class="select" value={courseId} on:change={e => selectCourse(e.currentTarget.value)} required>
          <option value="">Seleccionar materia</option>
          {#each courses as course}<option value={course.id}>{course.name} · {course.code}</option>{/each}
        </select>
      </label>
      <label class="field">
        Clave / Nombre de grupo
        <input class="input" bind:value={groupName} required placeholder="GPO-A · Matutino" />
      </label>
      <label class="field">
        Periodo académico
        <select class="select" bind:value={periodId} required>
          <option value="">Seleccionar periodo abierto</option>
          {#each periods.filter(x => x.status === 'open') as period}<option value={period.id}>{period.name}</option>{/each}
        </select>
      </label>
      <label class="field">
        Sede / Plantel
        <select class="select" bind:value={campusId} required>
          {#each campuses as campus}<option value={campus.id}>{campus.name} ({campus.city})</option>{/each}
        </select>
      </label>
      {#if isAdmin}
        <label class="field">
          Docente titular
          <select class="select" bind:value={teacherId} required>
            <option value="">Seleccionar docente</option>
            {#each teachers as teacher}<option value={teacher.id}>{teacher.name} ({teacher.email})</option>{/each}
          </select>
        </label>
      {/if}
      <label class="field">
        Cupo máximo de estudiantes
        <input class="input font-mono" type="number" min="1" max="500" bind:value={maxCapacity} required />
      </label>
      <label class="field">
        Horario
        <input class="input" bind:value={schedule} placeholder="Lun–Vie 09:00–11:00" />
      </label>
      <label class="field">
        Aula
        <input class="input" bind:value={classroom} placeholder="Aula A-1" />
      </label>
      <div class="full">
        <label class="checkbox">
          <input type="checkbox" bind:checked={override} /> Personalizar rubros y umbrales de semáforo para este grupo
        </label>
      </div>
      {#if override && selectedCourse}
        <label class="field">
          Nota mínima aprobatoria (Ámbar)
          <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={groupPassScore} />
        </label>
        <label class="field">
          Umbral de excelencia (Verde)
          <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={groupGreenThreshold} />
        </label>
        <div class="full">
          <GradingEditor bind:items={groupItems} label="Rubros del grupo (≤ 100 %)" allowPartial={true} />
        </div>
      {/if}
    </div>
    <div class="form-actions">
      <button class="button" type="button" on:click={() => (showGroupForm = false)}>Cancelar</button>
      <button
        class="button primary"
        type="submit"
        disabled={busy || !courseId || !periodId || (override && groupItems.reduce((sum, x) => sum + Number(x.weight), 0) > 100)}
      >
        Guardar grupo
      </button>
    </div>
  </form>
{/if}

{#if groups.length}
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th>Grupo / Horario</th>
          <th>Materia</th>
          <th>Sede / Periodo</th>
          <th>Cupo</th>
          <th>Estado</th>
          <th>Sábana Digital</th>
        </tr>
      </thead>
      <tbody>
        {#each groups as group}
          <tr>
            <td>
              <strong>{group.name}</strong>
              <br />
              <span class="small muted">{group.teacherName || ''} · {group.schedule || 'Horario por definir'} ({group.classroom || 'Aula'})</span>
            </td>
            <td>
              <strong>{group.courseName || courses.find(x => x.id === group.courseId)?.name}</strong>
              {#if group.courseCode}<br /><span class="font-mono small muted">{group.courseCode}</span>{/if}
            </td>
            <td>
              <span>{group.campusName || 'Apizaco'}</span>
              <br />
              <span class="small muted">{group.term}</span>
              {#if group.periodStatus === 'closed'}<span class="badge info" style="margin-left: .35rem;">Cerrado</span>{/if}
            </td>
            <td class="font-mono">
              <span class:danger={(group.availableSpots ?? 1) === 0} class="badge">
                <Users size={12} /> {group.enrolledCount ?? 0} / {group.maxCapacity ?? 25}
              </span>
            </td>
            <td>
              <span class:success={group.status === 'published'} class:teal={group.status === 'draft'} class="badge">
                {group.status === 'published' ? 'ACTA CERRADA' : 'CAPTURA ACTIVA'}
              </span>
            </td>
            <td>
              <a class="button primary" href={'/app/gradebook/' + group.id}>
                Sábana Digital <ArrowRight size={15} />
              </a>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="card empty">
    <strong>Aún no hay grupos activos.</strong>
    Crea un grupo seleccionando una materia y un periodo académico.
  </div>
{/if}

<style>
  .manager-heading { display: flex; justify-content: space-between; align-items: start; gap: 1rem; margin-bottom: 1rem; }
  .manager-heading h2 { margin: 0 0 .3rem; }
  .manager-heading p { margin: 0; }
  .manager-form { margin-bottom: 1rem; }
  .manager-form h3 { margin: 0 0 1.2rem; }
  .form-actions { display: flex; justify-content: flex-end; gap: .7rem; margin-top: 1.2rem; }
  .checkbox { display: inline-flex; align-items: center; gap: .55rem; font-size: .88rem; font-weight: 600; }
  .checkbox input { width: 17px; height: 17px; accent-color: var(--zrm-blue-700); }
  @media (max-width: 650px) { .manager-heading { flex-direction: column; } }
</style>
