<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api';
  import { session } from '$lib/session';
  import type { Group } from '$lib/types';
  let overview = { students: 0, teachers: 0, groups: 0, courses: 0, campuses: 2 };
  let groups: Group[] = [];
  let records: { effectiveAverage?: number | null; final: number | null; passed: boolean | null }[] = [];
  onMount(async () => {
    try {
      if ($session?.role === 'admin') overview = await api('/api/admin/overview');
      if ($session?.role === 'teacher') groups = (await api<{ groups: Group[] }>('/api/groups')).groups;
      if ($session?.role === 'student') records = (await api<{ records: typeof records }>('/api/kardex')).records;
    } catch {}
  });
</script>

<svelte:head><title>Portal Académico · Zenith Rating Manager</title></svelte:head>

{#if $session}
  <div class="dash-head">
    <p class="dash-date">
      {new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}<br />
      English Informatics Institute · Apizaco y Puebla
    </p>
    <h1 class="dash-title">Hola, {$session.name.split(' ')[0]}</h1>
  </div>

  {#if $session.role === 'admin'}
    <div class="stat-grid" style="margin-bottom: 3.5rem;">
      <div class="stat-card"><span>Estudiantes activos</span><strong>{overview.students}</strong></div>
      <div class="stat-card"><span>Docentes titulares</span><strong>{overview.teachers}</strong></div>
      <div class="stat-card"><span>Grupos en periodo</span><strong>{overview.groups}</strong></div>
      <div class="stat-card"><span>Materias catálogo</span><strong>{overview.courses}</strong></div>
    </div>

    <div class="dash-axis-section">
      <h2 class="h2">Control escolar</h2>
      <div class="dash-list">
        <a class="dash-row" href="/app/admin/users">
          <strong>Usuarios y perfiles 1:1</strong>
          <span>Alta transaccional de estudiantes, docentes y administradores por plantel</span>
          <span class="dash-go">Abrir →</span>
        </a>
        <a class="dash-row" href="/app/admin/academics">
          <strong>Periodos, materias y grupos</strong>
          <span>Ponderaciones hasta 100%, umbrales de semáforo y control de cupo</span>
          <span class="dash-go">Abrir →</span>
        </a>
        <a class="dash-row" href="/app/admin/groups">
          <strong>Inscripciones y sábanas</strong>
          <span>Matrícula individual o por plantilla Excel y supervisión de calificaciones</span>
          <span class="dash-go">Abrir →</span>
        </a>
        <a class="dash-row" href="/app/admin/corrections">
          <strong>Solicitudes de corrección</strong>
          <span>Aprobación o rechazo de rectificaciones sobre actas cerradas</span>
          <span class="dash-go">Abrir →</span>
        </a>
        <a class="dash-row" href="/app/admin/news">
          <strong>Comunicados y noticias</strong>
          <span>Editor sanitizado con estados borrador, publicado, archivado y vistas</span>
          <span class="dash-go">Abrir →</span>
        </a>
        <a class="dash-row" href="/app/admin/audit">
          <strong>Bitácora de auditoría JSONB</strong>
          <span>Historial inmutable de cambios con valores anteriores, nuevos e IP de origen</span>
          <span class="dash-go">Abrir →</span>
        </a>
      </div>
    </div>
  {:else if $session.role === 'teacher'}
    <div class="welcome-block">
      <div>
        <h2>Sábana Digital<br />verificada</h2>
      </div>
      <div>
        <p class="lead" style="color: #CBD5E1; margin: 0 0 1.5rem;">
          Tienes <strong style="color: #FFFFFF;">{groups.length}</strong> {groups.length === 1 ? 'grupo asignado' : 'grupos asignados'}. Configura los rubros ponderados, captura en lote y confirma mediante doble verificación para actualizar el Kárdex en tiempo real.
        </p>
        <a class="button teal" href="/app/teacher">Abrir mis grupos</a>
      </div>
    </div>
  {:else}
    <div class="welcome-block">
      <div>
        <h2>Kárdex en<br />tiempo real</h2>
      </div>
      <div>
        <p class="lead" style="color: #CBD5E1; margin: 0 0 1.5rem;">
          Tienes <strong style="color: #FFFFFF;">{records.length}</strong> {records.length === 1 ? 'materia inscrita' : 'materias inscritas'}. Revisa el desglose por rubro, porcentaje evaluado y semáforo académico, o descarga tu Kárdex en PDF.
        </p>
        <a class="button teal" href="/app/student">Consultar mi Kárdex</a>
      </div>
    </div>
  {/if}
{/if}

<style>
  .dash-head {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
    margin-bottom: 3rem;
  }
  .dash-date { margin: 0; color: var(--zrm-steel-500); font-size: var(--step-small); }
  .dash-title {
    margin: 0;
    font-size: clamp(2.4rem, 4.6vw, 4rem);
    line-height: 0.96;
    letter-spacing: -0.04em;
  }
  .dash-axis-section {
    display: grid;
    grid-template-columns: 32% 68%;
    align-items: start;
  }
  .dash-axis-section h2 { margin: 0; }
  .dash-list { display: grid; gap: 0.75rem; }
  .dash-row {
    display: grid;
    grid-template-columns: 220px 1fr auto;
    gap: 1.2rem;
    align-items: baseline;
    background: var(--zrm-ice-50);
    padding: 1.15rem 1.4rem;
    transition: background-color var(--t-hover) ease;
  }
  .dash-row:hover { background: var(--zrm-ice-100); }
  .dash-row strong { color: var(--zrm-navy-950); }
  .dash-row span { color: var(--zrm-steel-500); font-size: var(--step-small); }
  .dash-row .dash-go { color: var(--zrm-blue-700); font-weight: 700; }
  .welcome-block {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
    background: var(--zrm-navy-950);
    color: #FFFFFF;
    padding: clamp(2.2rem, 5vw, 4rem);
  }
  .welcome-block h2 {
    margin: 0;
    font-size: clamp(2.2rem, 4vw, 3.4rem);
    line-height: 0.96;
    letter-spacing: -0.04em;
    color: #FFFFFF;
  }
  @media (max-width: 820px) {
    .dash-head, .dash-axis-section, .welcome-block, .dash-row {
      grid-template-columns: 1fr;
      gap: 0.8rem;
    }
  }
</style>
