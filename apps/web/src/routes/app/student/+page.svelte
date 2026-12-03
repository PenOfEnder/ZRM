<script lang="ts">
  import { onMount } from 'svelte';
  import { BookOpen, CheckCircle2, Clock3, Download, TriangleAlert } from 'lucide-svelte';
  import { api, download } from '$lib/api';
  import type { GradingItem, SemaphoreCode, SemaphoreColor } from '$lib/types';
  import { academicStatusLabel, computeClientSemaphore, formatDate, formatScore } from '$lib/types';

  type KardexRecord = {
    enrollmentId: string;
    groupId: string;
    groupName: string;
    groupStatus: 'draft' | 'published';
    term: string;
    schedule?: string;
    classroom?: string;
    teacherName?: string;
    courseName: string;
    courseCode: string;
    courseLevel?: string;
    gradingItems: GradingItem[];
    passScore: string;
    greenThreshold?: string;
    publishedAt: string | null;
    scores: Record<string, number>;
    final: number | null;
    evaluatedPercentage: number;
    accumulatedPoints: number;
    partialAverage: number | null;
    finalAverage: number | null;
    effectiveAverage: number | null;
    passed: boolean | null;
    semaphore: SemaphoreColor;
    semaphoreCode: SemaphoreCode;
    semaphoreLabel: string;
  };

  type StudentInfo = {
    id: string;
    name: string;
    email: string;
    enrollmentNumber: string;
    academicStatus: string;
  };

  let student: StudentInfo | null = null;
  let records: KardexRecord[] = [];
  let generalAverage: number | null = null;
  let error = '';
  let loading = true;
  let selectedTerm = 'Todos';

  onMount(async () => {
    try {
      const res = await api<{ student: StudentInfo; generalAverage: number | null; records: KardexRecord[] }>('/api/kardex');
      student = res.student;
      records = res.records;
      generalAverage = res.generalAverage;
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo cargar tu Kárdex.';
    } finally {
      loading = false;
    }
  });

  $: terms = ['Todos', ...new Set(records.map(x => x.term))];
  $: filtered = selectedTerm === 'Todos' ? records : records.filter(x => x.term === selectedTerm);
  $: evaluatedRecords = records.filter(x => x.effectiveAverage != null);
  $: overall =
    generalAverage ??
    (evaluatedRecords.length
      ? Math.round((evaluatedRecords.reduce((sum, x) => sum + Number(x.effectiveAverage), 0) / evaluatedRecords.length) * 100) / 100
      : null);
  $: overallSemaphore = computeClientSemaphore(overall, 6, 8);

  async function exportKardex() {
    error = '';
    try {
      await download('/api/kardex/report.pdf');
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo descargar el Kárdex en PDF.';
    }
  }
</script>

<svelte:head><title>Kárdex en Tiempo Real · Zenith Rating Manager</title></svelte:head>

<div class="page-heading">
  <div>
    <span class="eyebrow">HUE-01 · KÁRDEX ACADÉMICO EN TIEMPO REAL</span>
    <h1 class="h1">Mi Kárdex Digital</h1>
    {#if student}
      <p class="muted">
        <span class="font-mono" style="color: var(--zrm-navy-950); font-weight: 600;">MATRÍCULA {student.enrollmentNumber}</span>
        · Estado: <strong>{academicStatusLabel[student.academicStatus] || 'Inscrito'}</strong>
      </p>
    {:else}
      <p class="muted">Consulta tu avance ponderado por rubro y semáforo académico en tiempo real.</p>
    {/if}
  </div>
  <button class="button primary" on:click={exportKardex} disabled={!records.length}>
    <Download size={16} /> Descargar Kárdex PDF
  </button>
</div>

{#if loading}
  <div class="loading">Sincronizando Kárdex y evaluaciones en tiempo real…</div>
{:else if error}
  <div class="notice error" role="alert">{error}</div>
{:else}
  <div class="kardex-summary">
    <div class="stat-card">
      <span>MATERIAS INSCRITAS</span>
      <strong>{records.length}</strong>
    </div>
    <div class="stat-card">
      <span>CON EVALUACIÓN ACTIVA</span>
      <strong>{evaluatedRecords.length}</strong>
    </div>
    <div class="stat-card">
      <span>PROMEDIO GENERAL ACUMULADO</span>
      <div style="display: flex; align-items: baseline; justify-content: space-between; gap: .6rem;">
        <strong>{overall == null ? '—' : overall.toFixed(2)}</strong>
        {#if overall != null}
          <span class={`badge ${overallSemaphore.color}`}>{overallSemaphore.code} · {overallSemaphore.label}</span>
        {/if}
      </div>
    </div>
  </div>

  {#if records.length}
    <div class="kardex-toolbar">
      <div>
        <h2 class="h2">Desglose por Periodo y Materia</h2>
        <p class="muted small">
          Semáforo normativo: <span class="badge green">OK Acreditado</span>
          <span class="badge amber">AL En riesgo</span>
          <span class="badge red">RP No acreditado</span>
        </p>
      </div>
      <label class="field">
        Filtrar por periodo
        <select class="select" bind:value={selectedTerm}>
          {#each terms as term}<option>{term}</option>{/each}
        </select>
      </label>
    </div>

    <div class="record-grid">
      {#each filtered as record}
        <article class="card record-card">
          <div class="record-head">
            <div>
              <p class="font-mono" style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.12em; color: var(--zrm-steel-500); margin: 0;">
                {record.courseCode} · {record.term} · {record.groupName}
              </p>
              <h3>{record.courseName}</h3>
              <p class="small muted">
                {record.teacherName ? `Docente: ${record.teacherName}` : 'English Informatics'}
                {#if record.schedule} · {record.schedule}{/if}
              </p>
            </div>
            <div style="display: flex; flex-direction: column; align-items: flex-end; gap: .35rem;">
              <span class={`badge ${record.semaphore}`}>
                {#if record.semaphore === 'green'}
                  <CheckCircle2 size={13} />
                {:else if record.semaphore === 'amber' || record.semaphore === 'red'}
                  <TriangleAlert size={13} />
                {:else}
                  <Clock3 size={13} />
                {/if}
                {record.effectiveAverage != null ? `${record.effectiveAverage.toFixed(2)} ` : ''}{record.semaphoreCode} · {record.semaphoreLabel}
              </span>
              <span class="font-mono" style="font-size: .68rem; color: var(--zrm-steel-500);">
                {record.groupStatus === 'published' ? `Acta cerrada ${formatDate(record.publishedAt)}` : `${record.evaluatedPercentage ?? 0}% evaluado en vivo`}
              </span>
            </div>
          </div>

          <div class="record-progress">
            <div style="display: flex; justify-content: space-between; font-size: .76rem;" class="font-mono">
              <span>PROGRESO EVALUADO: {record.evaluatedPercentage ?? 0}%</span>
              <span>PUNTOS ACUMULADOS: {formatScore(record.accumulatedPoints)} / 10.00</span>
            </div>
            <div class="progress-bar">
              <span
                style={`width: ${Math.min(100, record.evaluatedPercentage ?? 0)}%; background: ${
                  record.semaphore === 'green'
                    ? 'var(--zrm-success-600)'
                    : record.semaphore === 'amber'
                      ? 'var(--zrm-warn-600)'
                      : record.semaphore === 'red'
                        ? 'var(--zrm-danger-600)'
                        : 'var(--zrm-teal-600)'
                }`}
              ></span>
            </div>
          </div>

          {#if record.effectiveAverage != null}
            <div class="record-score">
              <div>
                <span>{record.evaluatedPercentage === 100 ? 'PROMEDIO FINAL PONDERADO' : 'PROMEDIO PARCIAL EN TIEMPO REAL'}</span>
                <strong class="font-mono">{formatScore(record.effectiveAverage)}</strong>
              </div>
              <span class="font-mono">
                Aprobación ≥ {Number(record.passScore).toFixed(1)} · Excelencia ≥ {Number(record.greenThreshold ?? 8).toFixed(1)}
              </span>
            </div>
          {:else}
            <div class="record-pending">
              <BookOpen size={20} />
              <p>Materia inscrita. Las calificaciones aparecerán aquí en tiempo real en cuanto el docente capture el primer rubro.</p>
            </div>
          {/if}

          <div class="record-breakdown">
            <h4>DESGLOSE POR RUBRO DE EVALUACIÓN</h4>
            {#each record.gradingItems as item}
              <div>
                <span>
                  {item.label}
                  <small class="font-mono">({item.weight}%)</small>
                </span>
                <strong class="font-mono">{formatScore(record.scores[item.key])}</strong>
              </div>
            {/each}
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <div class="card empty">
      <strong>Aún no tienes materias inscritas en tu Kárdex.</strong>
      Control Escolar asignará tus grupos al iniciar el periodo académico.
    </div>
  {/if}
{/if}

<style>
  .kardex-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 2rem; }
  .kardex-toolbar { display: flex; justify-content: space-between; gap: 1rem; align-items: end; margin-bottom: 1.1rem; }
  .kardex-toolbar h2 { margin: 0 0 .35rem; }
  .kardex-toolbar p { margin: 0; display: flex; align-items: center; gap: .4rem; flex-wrap: wrap; }
  .kardex-toolbar .field { min-width: 190px; }
  .record-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
  .record-card { padding: 0; overflow: hidden; border: 1px solid var(--zrm-mist-200); background: var(--zrm-paper); }
  .record-head { padding: 1.35rem 1.4rem 1rem; display: flex; justify-content: space-between; gap: 1rem; align-items: flex-start; }
  .record-head h3 { font-size: 1.15rem; margin: .3rem 0 .2rem; color: var(--zrm-navy-950); }
  .record-head p { margin: 0; }
  .record-progress { padding: 0 1.4rem 1rem; color: var(--zrm-steel-500); }
  .progress-bar { height: 5px; border-radius: 999px; background: var(--zrm-mist-200); margin-top: .4rem; overflow: hidden; }
  .progress-bar span { display: block; height: 100%; transition: width .3s ease-out; }
  .record-score {
    margin: 0 1.4rem;
    background: var(--zrm-ice-50);
    border: 1px solid var(--zrm-mist-200);
    border-radius: var(--zrm-radius-md);
    padding: .95rem 1.1rem;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: .8rem;
    flex-wrap: wrap;
  }
  .record-score span { color: var(--zrm-steel-500); font-size: .72rem; font-family: var(--zrm-font-mono); }
  .record-score div span { display: block; font-weight: 600; letter-spacing: .06em; }
  .record-score strong { display: block; font-size: 2.1rem; letter-spacing: -.04em; color: var(--zrm-navy-950); line-height: 1.1; margin-top: .2rem; }
  .record-breakdown { padding: 1.2rem 1.4rem 1.4rem; }
  .record-breakdown h4 {
    margin: 0 0 .65rem;
    font-family: var(--zrm-font-mono);
    font-size: .72rem;
    letter-spacing: .08em;
    color: var(--zrm-steel-500);
  }
  .record-breakdown > div {
    display: flex;
    justify-content: space-between;
    border-top: 1px solid var(--zrm-mist-200);
    padding: .62rem 0;
    font-size: .88rem;
  }
  .record-breakdown small { color: var(--zrm-steel-500); margin-left: .25rem; }
  .record-pending {
    margin: 0 1.4rem;
    background: var(--zrm-ice-50);
    border: 1px solid var(--zrm-mist-200);
    border-radius: var(--zrm-radius-md);
    padding: 1rem;
    color: var(--zrm-steel-500);
    display: flex;
    gap: .75rem;
    align-items: center;
  }
  .record-pending p { margin: 0; font-size: .84rem; line-height: 1.45; }
  @media (max-width: 880px) { .record-grid { grid-template-columns: 1fr; } }
  @media (max-width: 600px) {
    .kardex-summary { grid-template-columns: 1fr; }
    .kardex-toolbar { flex-direction: column; align-items: stretch; }
    .record-head { flex-direction: column; }
  }
</style>
