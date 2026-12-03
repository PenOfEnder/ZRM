<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowRight, Check, Clock3, X } from 'lucide-svelte';
  import { api, post } from '$lib/api';
  import type { GradeCorrection } from '$lib/types';
  import { formatDate } from '$lib/types';

  let corrections: GradeCorrection[] = [];
  let filter: 'pending' | 'resolved' = 'pending';
  let selectedId = ''; let note = ''; let busy = false; let loading = true; let error = ''; let success = '';
  async function load() { corrections = (await api<{ corrections: GradeCorrection[] }>('/api/corrections')).corrections; }
  onMount(async () => { try { await load(); } catch (e) { error = e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes.'; } finally { loading = false; } });
  $: visible = corrections.filter(item => filter === 'pending' ? item.status === 'pending' : item.status !== 'pending');
  async function review(id: string, decision: 'approved' | 'rejected') {
    busy = true; error = ''; success = '';
    try {
      await post(`/api/corrections/${id}/review`, { decision, note });
      success = decision === 'approved' ? 'Corrección aprobada. El Kárdex ya muestra la nota nueva.' : 'Solicitud rechazada. El motivo quedó registrado.';
      selectedId = ''; note = ''; await load();
    } catch (e) { error = e instanceof Error ? e.message : 'No se pudo revisar la solicitud.'; }
    finally { busy = false; }
  }
</script>

<svelte:head><title>Correcciones · Zenith</title></svelte:head>
<div class="page-heading"><div><a class="small muted" href="/app/admin">← Administración</a><h1 class="h1">Correcciones de notas</h1><p class="muted">Revisa cambios solicitados después de publicar resultados.</p></div><span class="badge warning"><Clock3 size={14} /> {corrections.filter(item => item.status === 'pending').length} pendientes</span></div>
{#if error}<div class="notice error" role="alert">{error}</div>{/if}
{#if success}<div class="notice success" role="status">{success}</div>{/if}
<div class="tabs" role="group" aria-label="Filtrar solicitudes"><button class:active={filter === 'pending'} on:click={() => filter = 'pending'}>Por revisar ({corrections.filter(item => item.status === 'pending').length})</button><button class:active={filter === 'resolved'} on:click={() => filter = 'resolved'}>Historial ({corrections.filter(item => item.status !== 'pending').length})</button></div>
{#if loading}<div class="loading">Cargando solicitudes…</div>{:else if visible.length}<div class="correction-list">{#each visible as item}<article class="correction-row"><div class="correction-top"><div><span class="small muted">{item.courseName} · {item.groupName} · {item.term}</span><h2>{item.studentName}</h2><p>Evaluación: <strong>{item.itemLabel}</strong></p></div><div class="score-change"><span>Nota publicada</span><div><strong>{Number(item.previousScore).toFixed(2)}</strong><ArrowRight size={18} /><strong>{Number(item.proposedScore).toFixed(2)}</strong></div></div></div><blockquote>{item.reason}</blockquote><div class="correction-meta"><span>Solicitada {formatDate(item.requestedAt)}</span>{#if item.status === 'pending'}<button class="button" on:click={() => { selectedId = selectedId === item.id ? '' : item.id; note = ''; }}>Revisar solicitud</button>{:else}<span class:success={item.status === 'approved'} class:danger={item.status === 'rejected'} class="badge">{item.status === 'approved' ? 'Aprobada' : 'Rechazada'}</span>{/if}</div>{#if selectedId === item.id && item.status === 'pending'}<div class="review-panel"><p>Al aprobar, la nota publicada cambia de inmediato y el alumno la verá en su Kárdex.</p><label class="field">Nota de revisión <span class="small muted">obligatoria al rechazar</span><textarea class="textarea" bind:value={note} maxlength="500" placeholder="Contexto adicional de la decisión"></textarea></label><div class="review-actions"><button class="button danger" disabled={busy || note.trim().length < 8} on:click={() => review(item.id, 'rejected')}><X size={16} /> Rechazar</button><button class="button primary" disabled={busy} on:click={() => review(item.id, 'approved')}><Check size={16} /> Aprobar cambio</button></div></div>{/if}{#if item.status !== 'pending' && item.reviewNote}<p class="review-note">Nota de revisión: {item.reviewNote}</p>{/if}</article>{/each}</div>{:else}<div class="card empty"><strong>{filter === 'pending' ? 'No hay correcciones pendientes.' : 'Aún no hay decisiones registradas.'}</strong>{filter === 'pending' ? 'Las solicitudes de docentes aparecerán aquí para su revisión.' : 'Las solicitudes aprobadas y rechazadas se mostrarán aquí.'}</div>{/if}

<style>
  .correction-list { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: #fff; }
  .correction-row { padding: 1.4rem; border-bottom: 1px solid var(--line); animation: pop-in .3s ease-out both; }
  .correction-row:last-child { border-bottom: 0; }
  .correction-top { display: flex; align-items: start; justify-content: space-between; gap: 1rem; }
  .correction-top h2 { margin: .25rem 0; font-size: 1.18rem; }
  .correction-top p { margin: 0; color: var(--muted); font-size: .86rem; }
  .score-change { padding: .7rem 1rem; border-radius: 8px; background: #eaf4ff; color: #075fae; text-align: right; flex: none; }
  .score-change span { font-size: .72rem; }
  .score-change div { display: flex; align-items: center; justify-content: flex-end; gap: .5rem; font-variant-numeric: tabular-nums; }
  .score-change strong { font-size: 1.18rem; }
  blockquote { margin: 1rem 0; padding: .15rem 0 .15rem 1rem; border-left: 1px solid var(--line); color: #3b3936; line-height: 1.5; }
  .correction-meta { display: flex; align-items: center; justify-content: space-between; gap: .8rem; color: var(--muted); font-size: .8rem; }
  .review-panel { margin-top: 1rem; padding: 1rem; border-radius: 8px; background: var(--paper); animation: pop-in .3s ease-out both; }
  .review-panel p { margin: 0 0 1rem; color: var(--muted); font-size: .87rem; }
  .review-panel .textarea { min-height: 80px; }
  .review-actions { display: flex; justify-content: flex-end; gap: .6rem; margin-top: 1rem; }
  .review-note { color: var(--muted); font-size: .85rem; margin-bottom: 0; }
  @media (max-width: 600px) { .correction-top { flex-direction: column; } .score-change { width: 100%; text-align: left; } .score-change div { justify-content: flex-start; } .correction-meta, .review-actions { flex-wrap: wrap; } }
</style>
