<script lang="ts">
  import CourseGroupManager from '$lib/CourseGroupManager.svelte';
  import PeriodManager from '$lib/PeriodManager.svelte';
  let periodVersion = 0;
</script>
<svelte:head><title>Cursos y grupos · Zenith</title></svelte:head>
<div class="page-heading"><div><a class="small muted" href="/app/admin">← Administración</a><h1 class="h1">Cursos y grupos</h1><p class="muted">Configura planes de evaluación y abre grupos por periodo.</p></div></div>
<PeriodManager onChanged={() => periodVersion++} />
{#key periodVersion}<CourseGroupManager isAdmin={true} />{/key}
