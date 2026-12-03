<script lang="ts">
  import { onMount } from 'svelte';
  import { Mail } from 'lucide-svelte';
  import { api } from '$lib/api';
  import { formatDate } from '$lib/types';
  type Inquiry = { id: string; name: string; email: string; message: string; kind: string; createdAt: string };
  let inquiries: Inquiry[] = []; let error = '';
  onMount(async () => { try { inquiries = (await api<{ inquiries: Inquiry[] }>('/api/inquiries')).inquiries; } catch (e) { error = e instanceof Error ? e.message : 'No se pudieron cargar las solicitudes.'; } });
</script>
<svelte:head><title>Solicitudes · Zenith</title></svelte:head>
<div class="page-heading"><div><a class="small muted" href="/app/admin">← Administración</a><h1 class="h1">Solicitudes</h1><p class="muted">Mensajes recibidos desde contacto y admisiones.</p></div></div>
{#if error}<div class="notice error" role="alert">{error}</div>{/if}
{#if inquiries.length}<div class="inquiry-grid">{#each inquiries as item}<article class="card"><div class="inquiry-top"><span class="badge info">{item.kind === 'admissions' ? 'Admisiones' : 'Contacto'}</span><span class="small muted">{formatDate(item.createdAt)}</span></div><h2>{item.name}</h2><a href={'mailto:' + item.email}>{item.email}</a><p>{item.message}</p></article>{/each}</div>{:else}<div class="card empty"><Mail size={30} style="margin: auto auto .6rem;" /><strong>Sin solicitudes por ahora.</strong>Los mensajes del sitio aparecerán aquí.</div>{/if}
<style>.inquiry-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 1rem; } .inquiry-top { display: flex; justify-content: space-between; gap: 1rem; } article h2 { margin: 1rem 0 .3rem; font-size: 1.1rem; } article a { color: var(--blue); font-size: .9rem; } article p { white-space: pre-wrap; line-height: 1.6; font-size: .92rem; } @media (max-width: 700px) { .inquiry-grid { grid-template-columns: 1fr; } }</style>
