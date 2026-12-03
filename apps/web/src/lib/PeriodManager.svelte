<script lang="ts">
  import { onMount } from 'svelte';
  import { CalendarDays, Check, LockKeyhole, Plus, RotateCcw } from 'lucide-svelte';
  import { api, post } from './api';
  import type { AcademicPeriod, Group } from './types';
  import { formatDate } from './types';

  export let onChanged: () => void = () => {};

  let periods: AcademicPeriod[] = [];
  let groups: Group[] = [];
  let name = ''; let startsOn = ''; let endsOn = '';
  let showCreate = false; let selectedId = ''; let reopenReason = '';
  let busy = false; let error = ''; let success = '';
  async function load() {
    const [periodData, groupData] = await Promise.all([api<{ periods: AcademicPeriod[] }>('/api/periods'), api<{ groups: Group[] }>('/api/groups')]);
    periods = periodData.periods; groups = groupData.groups;
  }
  onMount(() => { load().catch(e => error = e.message); });
  async function createPeriod() {
    busy = true; error = ''; success = '';
    try {
      await post('/api/periods', { name, startsOn: startsOn || null, endsOn: endsOn || null });
      name = ''; startsOn = ''; endsOn = ''; showCreate = false; success = 'Periodo creado. Ya puedes asignarle grupos.'; await load(); onChanged();
    } catch (e) { error = e instanceof Error ? e.message : 'No se pudo crear el periodo.'; }
    finally { busy = false; }
  }
  async function closePeriod(id: string) {
    busy = true; error = ''; success = '';
    try { await post(`/api/periods/${id}/close`, { confirm: true }); selectedId = ''; success = 'Periodo cerrado. Su historial quedó protegido.'; await load(); onChanged(); }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudo cerrar el periodo.'; }
    finally { busy = false; }
  }
  async function reopenPeriod(id: string) {
    busy = true; error = ''; success = '';
    try { await post(`/api/periods/${id}/reopen`, { reason: reopenReason }); selectedId = ''; reopenReason = ''; success = 'Periodo reabierto. El motivo quedó en auditoría.'; await load(); onChanged(); }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudo reabrir el periodo.'; }
    finally { busy = false; }
  }
</script>

<section class="period-section" aria-labelledby="period-title">
  <div class="period-heading"><div><h2 id="period-title" class="h2">Periodos académicos</h2><p class="small muted">El cierre protege las notas publicadas. Puedes reabrir un periodo con un motivo registrado.</p></div><button class="button primary" on:click={() => showCreate = !showCreate}><Plus size={17} /> Nuevo periodo</button></div>
  {#if error}<div class="notice error" role="alert">{error}</div>{/if}
  {#if success}<div class="notice success" role="status">{success}</div>{/if}
  {#if showCreate}<form class="card period-form" on:submit|preventDefault={createPeriod}><div class="period-form-fields"><label class="field">Nombre<input class="input" bind:value={name} required minlength="3" maxlength="80" placeholder="Otoño 2026" /></label><label class="field"><span>Inicio <span class="optional">· opcional</span></span><input class="input" type="date" bind:value={startsOn} /></label><label class="field"><span>Fin <span class="optional">· opcional</span></span><input class="input" type="date" min={startsOn || undefined} bind:value={endsOn} /></label></div><div class="form-actions"><button class="button" type="button" on:click={() => showCreate = false}>Cancelar</button><button class="button primary" disabled={busy || !name.trim()}>Crear periodo</button></div></form>{/if}
  {#if periods.length}<div class="period-list">{#each periods as period}<article class="period-row"><div class="period-icon" class:closed={period.status === 'closed'}>{#if period.status === 'closed'}<LockKeyhole size={22} />{:else}<CalendarDays size={22} />{/if}</div><div class="period-main"><div class="period-name"><h3>{period.name}</h3><span class:success={period.status === 'open'} class:info={period.status === 'closed'} class="badge">{period.status === 'open' ? 'Abierto' : 'Cerrado'}</span></div><p>{period.startsOn && period.endsOn ? `${formatDate(period.startsOn)} — ${formatDate(period.endsOn)}` : 'Sin fechas definidas'} <span aria-hidden="true">·</span> {groups.filter(group => group.periodId === period.id).length} grupos</p>{#if selectedId === period.id}<div class="period-confirm">{#if period.status === 'open'}<p>Para cerrar, todos sus grupos deben tener resultados publicados y sin correcciones pendientes.</p><div class="form-actions"><button class="button" on:click={() => selectedId = ''}>Cancelar</button><button class="button primary" disabled={busy} on:click={() => closePeriod(period.id)}><Check size={16} /> Confirmar cierre</button></div>{:else}<label class="field">Motivo de reapertura<textarea class="textarea" bind:value={reopenReason} minlength="12" maxlength="500" placeholder="Explica por qué se necesita revisar este periodo"></textarea></label><div class="form-actions"><button class="button" on:click={() => selectedId = ''}>Cancelar</button><button class="button primary" disabled={busy || reopenReason.trim().length < 12} on:click={() => reopenPeriod(period.id)}><RotateCcw size={16} /> Reabrir periodo</button></div>{/if}</div>{/if}</div><button class="button period-action" on:click={() => { selectedId = selectedId === period.id ? '' : period.id; reopenReason = ''; }}>{period.status === 'open' ? 'Cerrar' : 'Reabrir'}</button></article>{/each}</div>{:else}<div class="card empty"><strong>Aún no hay periodos.</strong>Crea uno antes de abrir grupos.</div>{/if}
</section>

<style>
  .period-section { margin-bottom: 3rem; }
  .period-heading { display: flex; align-items: start; justify-content: space-between; gap: 1rem; margin-bottom: 1.1rem; }
  .period-heading h2 { margin: 0 0 .35rem; }
  .period-heading p { margin: 0; }
  .period-form { margin-bottom: 1rem; animation: pop-in .3s ease-out both; }
  .period-form-fields { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 1rem; }
  .optional { color: var(--muted); font-weight: 400; }
  .form-actions { display: flex; justify-content: flex-end; gap: .6rem; margin-top: 1rem; }
  .period-list { border: 1px solid var(--line); border-radius: 12px; background: #fff; overflow: hidden; }
  .period-row { display: flex; align-items: flex-start; gap: 1rem; padding: 1.1rem 1.25rem; border-bottom: 1px solid var(--line); }
  .period-row:last-child { border-bottom: 0; }
  .period-icon { display: grid; place-items: center; width: 42px; height: 42px; flex: none; border-radius: 10px; background: #eaf4ff; color: var(--blue-dark); }
  .period-icon.closed { background: #f0efed; color: var(--muted); }
  .period-main { flex: 1; min-width: 0; }
  .period-name { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; }
  .period-name h3 { margin: 0; font-size: 1rem; }
  .period-main > p { margin: .3rem 0 0; color: var(--muted); font-size: .83rem; }
  .period-action { margin-left: auto; }
  .period-confirm { margin-top: 1rem; padding: 1rem; background: var(--paper); border-radius: 8px; animation: pop-in .3s ease-out both; }
  .period-confirm p { margin: 0; color: var(--muted); font-size: .88rem; }
  .period-confirm .textarea { min-height: 80px; }
  @media (max-width: 720px) { .period-heading { flex-direction: column; } .period-form-fields { grid-template-columns: 1fr; } .period-row { flex-wrap: wrap; } .period-action { margin-left: 3.6rem; } }
</style>
