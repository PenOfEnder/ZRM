<script lang="ts">
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';
  import InquiryForm from '$lib/InquiryForm.svelte';
</script>

<svelte:head>
  <title>Contacto · English Informatics Institute</title>
  <meta name="description" content="Contacta a los planteles Apizaco y Puebla de English Informatics Institute." />
</svelte:head>

<PublicHeader />

<main class="contact-page">
  <div class="contact-head">
    <p class="contact-standfirst">Atención directa en Control Escolar de lunes a sábado de 08:00 a 20:00 horas.</p>
    <h1 class="contact-title">Contacto<br />directo</h1>
  </div>

  <div class="contact-grid">
    <div class="contact-places">
      <div>
        <strong>Plantel Apizaco</strong>
        <p class="muted">Av. 16 de Septiembre, Centro · Apizaco, Tlaxcala</p>
      </div>
      <div>
        <strong>Plantel Puebla</strong>
        <p class="muted">Av. Juárez, Zona Esmeralda · Puebla, Puebla</p>
      </div>
    </div>

    <div class="contact-form-box" data-ui>
      <h2 class="h2" style="margin: 0 0 0.4rem;">Enviar mensaje</h2>
      <p class="muted small" style="margin: 0 0 1.5rem;">Responderemos a tu correo electrónico.</p>
      <InquiryForm />
    </div>
  </div>
</main>

<PublicFooter />

<style>
  .contact-page { padding: clamp(4.5rem, 8vw, 7.5rem) var(--margin); background: var(--zrm-paper); }
  .contact-head {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
    margin-bottom: clamp(3.5rem, 6vw, 5.5rem);
  }
  .contact-standfirst { margin: 0; max-width: 30ch; color: var(--zrm-steel-500); }
  .contact-title {
    margin: 0;
    font-size: clamp(2.8rem, 6.2vw, 5.6rem);
    line-height: 0.94;
    letter-spacing: -0.045em;
  }
  .contact-grid {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
  }
  .contact-places { display: grid; gap: 1.5rem; padding-right: 2rem; }
  .contact-places p { margin: 0.25rem 0 0; }
  .contact-form-box { background: var(--zrm-ice-50); padding: clamp(1.6rem, 3.5vw, 2.6rem); }
  @media (max-width: 820px) {
    .contact-head, .contact-grid { grid-template-columns: 1fr; gap: 1.5rem; }
    .contact-places { padding-right: 0; }
  }
</style>
