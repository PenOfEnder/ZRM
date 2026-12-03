<script lang="ts">
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';
  import InquiryForm from '$lib/InquiryForm.svelte';
</script>

<svelte:head>
  <title>Admisiones · English Informatics Institute</title>
  <meta name="description" content="Solicita informes e inscripción en los planteles Apizaco y Puebla de English Informatics Institute." />
</svelte:head>

<PublicHeader />

<main class="adm-page">
  <div class="adm-head">
    <p class="adm-standfirst">Inscripciones abiertas para Inglés (A1–C1) e Informática en Apizaco y Puebla.</p>
    <h1 class="adm-title">Inicia tu<br />inscripción</h1>
  </div>

  <div class="adm-grid">
    <div class="adm-notes">
      <p class="lead">
        Al confirmar tu matrícula en Control Escolar recibirás tu clave institucional y acceso inmediato a tu Kárdex digital.
      </p>
      <p class="muted">
        Plantel Apizaco · Av. 16 de Septiembre, Centro<br />
        Plantel Puebla · Av. Juárez, Zona Esmeralda
      </p>
    </div>

    <div class="adm-form-box" data-ui>
      <h2 class="h2" style="margin: 0 0 0.4rem;">Solicitar información</h2>
      <p class="muted small" style="margin: 0 0 1.5rem;">Indica el programa y plantel de tu interés.</p>
      <InquiryForm kind="admissions" />
    </div>
  </div>
</main>

<PublicFooter />

<style>
  .adm-page { padding: clamp(4.5rem, 8vw, 7.5rem) var(--margin); background: var(--zrm-paper); }
  .adm-head {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
    margin-bottom: clamp(3.5rem, 6vw, 5.5rem);
  }
  .adm-standfirst { margin: 0; max-width: 30ch; color: var(--zrm-steel-500); }
  .adm-title {
    margin: 0;
    font-size: clamp(2.8rem, 6.2vw, 5.6rem);
    line-height: 0.94;
    letter-spacing: -0.045em;
  }
  .adm-grid {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
  }
  .adm-notes { padding-right: 2rem; display: grid; gap: 1.2rem; }
  .adm-notes p { margin: 0; }
  .adm-form-box { background: var(--zrm-ice-50); padding: clamp(1.6rem, 3.5vw, 2.6rem); }
  @media (max-width: 820px) {
    .adm-head, .adm-grid { grid-template-columns: 1fr; gap: 1.5rem; }
    .adm-notes { padding-right: 0; }
  }
</style>
