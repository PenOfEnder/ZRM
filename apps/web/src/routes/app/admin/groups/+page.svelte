<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowRight } from 'lucide-svelte';
  import { api } from '$lib/api';
  import type { Group } from '$lib/types';
  let groups: Group[] = []; let error = '';
  onMount(async () => { try { groups = (await api<{ groups: Group[] }>('/api/groups')).groups; } catch (e) { error = e instanceof Error ? e.message : 'No se pudieron cargar los grupos.'; } });
</script>
<svelte:head><title>Inscripciones y notas · Zenith</title></svelte:head>
<div class="page-heading"><div><a class="small muted" href="/app/admin">← Administración</a><h1 class="h1">Inscripciones y notas</h1><p class="muted">Abre un grupo para inscribir alumnos y supervisar su sábana de calificaciones.</p></div><a class="button primary" href="/app/admin/academics">Crear grupo</a></div>
{#if error}<div class="notice error" role="alert">{error}</div>{/if}
{#if groups.length}<div class="table-wrap"><table class="table"><thead><tr><th>Grupo</th><th>Curso</th><th>Docente</th><th>Periodo</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>{#each groups as group}<tr><td><strong>{group.name}</strong></td><td>{group.courseName}</td><td>{group.teacherName}</td><td>{group.term}{#if group.periodStatus === 'closed'}<span class="badge info" style="margin-left: .35rem;">Cerrado</span>{/if}</td><td><span class:success={group.status === 'published'} class:warning={group.status === 'draft'} class="badge">{group.status === 'published' ? 'Publicado' : 'Borrador'}</span></td><td><a class="button" href={'/app/gradebook/' + group.id}>Abrir <ArrowRight size={16} /></a></td></tr>{/each}</tbody></table></div>{:else}<div class="card empty"><strong>No hay grupos todavía.</strong>Crea uno para comenzar a inscribir alumnos.</div>{/if}
