<script lang="ts">
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';
</script>

<svelte:head>
  <title>Nosotros · English Informatics Institute</title>
  <meta name="description" content="Conoce el enfoque de English Informatics Institute y sus planteles en Apizaco y Puebla." />
</svelte:head>

<PublicHeader />

<main>
  <section class="about-hero">
    <div class="about-hero-grid">
      <p class="about-deck">English Informatics Institute · Apizaco y Puebla</p>
      <h1 class="about-title">Inglés y cómputo<br />con rigor diario</h1>
    </div>
  </section>

  <section class="about-body">
    <div class="about-row">
      <h2>Dos sedes,<br />un estándar</h2>
      <div class="about-copy">
        <p class="lead">
          Desde nuestros planteles en Apizaco, Tlaxcala y Puebla, Puebla, formamos estudiantes en dominio comunicativo del idioma inglés y disciplinas de informática técnica.
        </p>
        <p>
          Zenith Rating Manager (ZRM) nace para que el seguimiento académico tenga la misma precisión que exigimos en el aula: ponderaciones claras desde el primer día, captura verificada y Kárdex consultable desde cualquier teléfono.
        </p>
        <a class="button primary" href="/programs" style="margin-top: 1rem;">Explorar programas</a>
      </div>
    </div>
  </section>
</main>

<PublicFooter />

<style>
  .about-hero {
    background: var(--zrm-navy-950);
    color: #FFFFFF;
    padding: clamp(4.5rem, 9vw, 8rem) var(--margin);
  }
  .about-hero-grid {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
  }
  .about-deck {
    margin: 0;
    font-size: var(--step-body);
    color: #CBD5E1;
  }
  .about-title {
    margin: 0;
    font-size: clamp(2.8rem, 6.2vw, 5.6rem);
    line-height: 0.94;
    letter-spacing: -0.045em;
    color: #FFFFFF;
  }
  .about-body {
    background: var(--zrm-paper);
    padding: clamp(5rem, 9vw, 8rem) var(--margin);
  }
  .about-row {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
  }
  .about-row h2 {
    margin: 0;
    font-size: clamp(2rem, 3.6vw, 3.2rem);
    line-height: 0.98;
    letter-spacing: -0.035em;
  }
  .about-copy {
    max-width: 54ch;
    display: grid;
    gap: 1.2rem;
  }
  .about-copy p { margin: 0; }
  @media (max-width: 820px) {
    .about-hero-grid, .about-row { grid-template-columns: 1fr; gap: 1.5rem; }
  }
</style>
