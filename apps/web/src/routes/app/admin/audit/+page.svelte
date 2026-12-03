<script lang="ts">
  import { onMount } from 'svelte';
  import { ChevronDown, ChevronUp, FileClock, Filter } from 'lucide-svelte';
  import { api } from '$lib/api';

  type AuditEvent = {
    id: string;
    action: string;
    actionType?: 'INSERT' | 'UPDATE' | 'DELETE';
    entityType: string;
    entityId: string | null;
    actorName: string | null;
    actorEmail?: string | null;
    sourceIp?: string | null;
    createdAt: string;
    before: unknown;
    after: unknown;
  };

  let events: AuditEvent[] = [];
  let error = '';
  let loading = true;
  let filterEntity = '';
  let filterActionType = '';
  let filterFrom = '';
  let filterTo = '';
  let expandedId: string | null = null;

  const actionLabel: Record<string, string> = {
    create: 'Alta de registro',
    update: 'Actualización',
    enroll: 'Inscripción académica',
    enroll_import: 'Importación de matrícula',
    grade_draft: 'Captura individual',
    grade_batch_insert: 'Captura masiva Sábana (INSERT)',
    grade_batch_update: 'Actualización masiva Sábana (UPDATE)',
    grade_import: 'Importación de notas Excel',
    grade_publish: 'Oficialización de nota',
    grade_correction: 'Corrección aprobada',
    publish: 'Cierre de acta de grupo',
    update_grading: 'Actualización de rubros',
    create_rubric: 'Alta de rubro de evaluación',
    close: 'Cierre de periodo',
    reopen: 'Reapertura de periodo'
  };

  const entityLabel: Record<string, string> = {
    user: 'usuarios (+1:1)',
    campus: 'sedes',
    period: 'periodos_academicos',
    course: 'materias',
    group: 'grupos',
    enrollment: 'inscripciones',
    evaluation_item: 'rubros_evaluacion',
    grade: 'calificaciones',
    correction: 'correcciones',
    post: 'publicaciones',
    category: 'categorias'
  };

  async function load() {
    loading = true;
    error = '';
    try {
      const params = new URLSearchParams();
      if (filterEntity) params.set('entityType', filterEntity);
      if (filterActionType) params.set('actionType', filterActionType);
      if (filterFrom) params.set('from', filterFrom);
      if (filterTo) params.set('to', filterTo);
      const qs = params.toString();
      events = (await api<{ events: AuditEvent[] }>(`/api/audit${qs ? `?${qs}` : ''}`)).events;
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo cargar la bitácora de auditoría.';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    load();
  });

  function toggleExpand(id: string) {
    expandedId = expandedId === id ? null : id;
  }
</script>

<svelte:head><title>Auditoría JSONB · Zenith Rating Manager</title></svelte:head>

<div class="page-heading">
  <div>
    <a class="small muted" href="/app/admin">← Administración</a>
    <span class="eyebrow" style="display: block; margin-top: .25rem;">RF-08 · TRAZABILIDAD E INTEGRIDAD ACID</span>
    <h1 class="h1">Bitácora de Auditoría (`auditoria_cambios`)</h1>
    <p class="muted">Trazabilidad inmutable con IP de origen (`INET`) y comparación `JSONB` de valores anteriores vs. nuevos.</p>
  </div>
</div>

<form class="card audit-filters" on:submit|preventDefault={load} style="margin-bottom: 1.2rem;">
  <label class="field">
    Tabla / Entidad afectada
    <select class="select font-mono" bind:value={filterEntity} on:change={load}>
      <option value="">Todas las tablas</option>
      <option value="grade">calificaciones</option>
      <option value="enrollment">inscripciones</option>
      <option value="evaluation_item">rubros_evaluacion</option>
      <option value="group">grupos</option>
      <option value="user">usuarios</option>
      <option value="period">periodos_academicos</option>
      <option value="post">publicaciones</option>
      <option value="correction">correcciones</option>
    </select>
  </label>
  <label class="field">
    Acción SQL (`accion_auditoria`)
    <select class="select font-mono" bind:value={filterActionType} on:change={load}>
      <option value="">Todas (INSERT / UPDATE / DELETE)</option>
      <option value="INSERT">INSERT</option>
      <option value="UPDATE">UPDATE</option>
      <option value="DELETE">DELETE</option>
    </select>
  </label>
  <label class="field">
    Desde
    <input class="input font-mono" type="date" bind:value={filterFrom} on:change={load} />
  </label>
  <label class="field">
    Hasta
    <input class="input font-mono" type="date" bind:value={filterTo} on:change={load} />
  </label>
  <button class="button primary" type="submit"><Filter size={15} /> Filtrar</button>
</form>

{#if error}<div class="notice error" role="alert">{error}</div>{/if}

{#if loading}
  <div class="loading">Consultando eventos de auditoría…</div>
{:else if events.length}
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th>Fecha / Hora</th>
          <th>Autor</th>
          <th>IP Origen</th>
          <th>Acción</th>
          <th>Tabla Afectada</th>
          <th>Diff JSONB</th>
        </tr>
      </thead>
      <tbody>
        {#each events as event}
          <tr>
            <td class="font-mono" style="font-size: .78rem;">
              {new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(event.createdAt))}
            </td>
            <td>
              <strong>{event.actorName || 'Sistema'}</strong>
              {#if event.actorEmail}<br /><span class="small muted">{event.actorEmail}</span>{/if}
            </td>
            <td class="font-mono" style="font-size: .78rem;">{event.sourceIp || '127.0.0.1'}</td>
            <td>
              <span
                class="badge"
                class:green={event.actionType === 'INSERT'}
                class:info={event.actionType === 'UPDATE' || !event.actionType}
                class:red={event.actionType === 'DELETE'}
              >
                {event.actionType || 'UPDATE'}
              </span>
              <span class="small" style="margin-left: .35rem;">{actionLabel[event.action] || event.action}</span>
            </td>
            <td class="font-mono" style="font-size: .8rem;">
              {entityLabel[event.entityType] || event.entityType}
            </td>
            <td>
              <button class="button" style="min-height: 32px; padding: .3rem .65rem; font-size: .76rem;" on:click={() => toggleExpand(event.id)}>
                {expandedId === event.id ? 'Ocultar JSONB' : 'Ver Antes / Después'}
                {#if expandedId === event.id}<ChevronUp size={14} />{:else}<ChevronDown size={14} />{/if}
              </button>
            </td>
          </tr>
          {#if expandedId === event.id}
            <tr>
              <td colspan="6" style="background: var(--zrm-ice-50); padding: 1rem;">
                <div class="diff-grid">
                  <div>
                    <span class="eyebrow" style="color: var(--zrm-steel-500);">VALORES ANTERIORES (JSONB)</span>
                    <pre class="json-box font-mono">{JSON.stringify(event.before ?? null, null, 2)}</pre>
                  </div>
                  <div>
                    <span class="eyebrow" style="color: var(--zrm-teal-600);">VALORES NUEVOS (JSONB)</span>
                    <pre class="json-box font-mono">{JSON.stringify(event.after ?? null, null, 2)}</pre>
                  </div>
                </div>
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="card empty">
    <FileClock size={30} style="margin: auto auto .6rem;" />
    <strong>Sin eventos de auditoría para este filtro.</strong>
    Todas las transacciones sobre calificaciones, inscripciones, usuarios y publicaciones se registran aquí automáticamente.
  </div>
{/if}

<style>
  .audit-filters { display: grid; grid-template-columns: repeat(4, 1fr) auto; gap: .8rem; align-items: end; }
  .diff-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .json-box {
    margin: .4rem 0 0;
    padding: .8rem;
    background: var(--zrm-paper);
    border: 1px solid var(--zrm-mist-200);
    border-radius: 6px;
    font-size: .76rem;
    overflow-x: auto;
    max-height: 220px;
  }
  @media (max-width: 820px) {
    .audit-filters { grid-template-columns: 1fr 1fr; }
    .diff-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 520px) {
    .audit-filters { grid-template-columns: 1fr; }
  }
</style>
