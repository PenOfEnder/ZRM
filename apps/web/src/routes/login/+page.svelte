<script lang="ts">
  import { goto } from '$app/navigation';
  import { post } from '$lib/api';
  import { session, type User } from '$lib/session';
  import PublicHeader from '$lib/PublicHeader.svelte';
  let email = '';
  let password = '';
  let error = '';
  let busy = false;
  async function submit() {
    busy = true;
    error = '';
    try {
      const result = await post<{ user: User }>('/api/auth/login', { email, password });
      session.set(result.user);
      await goto('/app');
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo iniciar sesión.';
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>Entrar al portal · Zenith Rating Manager</title>
  <meta name="description" content="Accede a tu portal académico de English Informatics Institute." />
</svelte:head>

<PublicHeader />

<main class="login-page">
  <div class="login-copy">
    <img src="/brand/zrm-horizontal-dark.svg" alt="ZRM, Zenith Rating Manager" width="190" height="47" style="margin-bottom: 2.5rem;" />
    <h1 class="login-title">Acceso<br />institucional</h1>
    <p>
      Inicia sesión con tu correo de English Informatics para consultar tu Kárdex en tiempo real, capturar calificaciones en la Sábana Digital o administrar los planteles de Apizaco y&nbsp;Puebla.
    </p>
  </div>

  <div class="login-panel">
    <div class="login-card" data-ui>
      <img src="/brand/zrm-horizontal-color.svg" alt="ZRM" width="144" height="36" style="margin-bottom: 1.5rem;" />
      <h2 class="h2" style="margin: 0 0 0.4rem;">Iniciar sesión</h2>
      <p class="muted small" style="margin: 0;">Credenciales verificadas con sesiones revocables.</p>
      <form class="stack" on:submit|preventDefault={submit} style="margin-top: 1.6rem;">
        <label class="field">
          Correo institucional
          <input class="input" type="email" autocomplete="username" bind:value={email} required placeholder="usuario@englishinformatics.local" />
        </label>
        <label class="field">
          Contraseña
          <input class="input" type="password" autocomplete="current-password" bind:value={password} required placeholder="••••••••••••" />
        </label>
        {#if error}<div class="notice error" role="alert">{error}</div>{/if}
        <button class="button primary" disabled={busy} type="submit" style="width: 100%; margin-top: 0.4rem;">
          {busy ? 'Verificando…' : 'Entrar al portal'}
        </button>
      </form>
      <p class="small muted" style="margin-top: 1.4rem; margin-bottom: 0;">
        ¿Sin cuenta activa? Solicita tu alta en la Coordinación de Control Escolar.
      </p>
    </div>
  </div>
</main>

<style>
  .login-page {
    display: grid;
    grid-template-columns: 42% 58%;
    min-height: calc(100vh - 64px);
  }
  .login-copy {
    background: var(--zrm-navy-950);
    color: #FFFFFF;
    padding: clamp(2.5rem, 6vw, 5rem);
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .login-title {
    font-size: clamp(2.4rem, 4.4vw, 3.8rem);
    line-height: 0.96;
    letter-spacing: -0.04em;
    font-weight: 700;
    margin: 0 0 1.25rem;
    color: #FFFFFF;
  }
  .login-copy p { color: #CBD5E1; max-width: 42ch; line-height: 1.6; font-size: var(--step-body); margin: 0; }
  .login-panel { display: grid; place-items: center; padding: 2rem; background: var(--zrm-ice-50); }
  .login-card { width: min(100%, 440px); padding: 2.2rem; background: var(--zrm-paper); }
  @media (max-width: 820px) {
    .login-page { grid-template-columns: 1fr; }
    .login-copy { padding: 2.5rem 1.5rem; }
    .login-panel { padding: 2rem 1.25rem; }
  }
</style>
