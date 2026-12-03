<script lang="ts">
  import type { Program } from '$lib/types';
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';
  export let data: { programs: Program[] };
  let programs: Program[] = data.programs;
</script>

<svelte:head>
  <title>Programas · English Informatics Institute</title>
  <meta name="description" content="Conoce los programas académicos de Inglés e Informática de English Informatics Institute." />
</svelte:head>

<PublicHeader />

<main class="programs-page">
  <div class="programs-head">
    <p class="programs-standfirst">Oferta educativa en Apizaco y Puebla con evaluación ponderada en tiempo real.</p>
    <h1 class="programs-title">Programas<br />académicos</h1>
  </div>

  {#if programs.length}
    <div class="program-rows">
      {#each programs as program}
        <article class="program-row">
          <h2>{program.name}</h2>
          <p>{program.description || 'Formación presencial con seguimiento en Kárdex digital y evaluación por rubros.'}</p>
          <div>
            <a class="button primary" href="/admissions">Solicitar admisión</a>
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <div class="card empty">
      <strong>Programas en actualización.</strong>
      Contáctanos para conocer los horarios del periodo vigente.
    </div>
  {/if}
</main>

<PublicFooter />

<style>
  .programs-page { padding: clamp(4.5rem, 8vw, 7.5rem) var(--margin); background: var(--zrm-paper); }
  .programs-head {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
    margin-bottom: clamp(4rem, 7vw, 6.5rem);
  }
  .programs-standfirst { margin: 0; max-width: 30ch; color: var(--zrm-steel-500); }
  .programs-title {
    margin: 0;
    font-size: clamp(2.8rem, 6.2vw, 5.6rem);
    line-height: 0.94;
    letter-spacing: -0.045em;
  }
  .program-rows { display: grid; gap: 2rem; }
  .program-row {
    display: grid;
    grid-template-columns: 42% 38% 20%;
    align-items: start;
    background: var(--zrm-ice-50);
    padding: clamp(1.8rem, 3.5vw, 2.8rem);
  }
  .program-row h2 { margin: 0; font-size: clamp(1.6rem, 2.5vw, 2.2rem); line-height: 1.05; }
  .program-row p { margin: 0; color: var(--zrm-ink-800); max-width: 46ch; }
  .program-row div { display: flex; justify-content: flex-end; }
  @media (max-width: 820px) {
    .programs-head, .program-row { grid-template-columns: 1fr; gap: 1.2rem; }
    .program-row div { justify-content: flex-start; }
  }
</style>
