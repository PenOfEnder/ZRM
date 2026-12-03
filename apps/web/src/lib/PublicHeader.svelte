<script lang="ts">
  import { session } from './session';
  let open = false;
</script>

<header class="public-header">
  <div class="public-header-inner">
    <a class="brand-block" href="/" aria-label="Zenith Rating Manager, inicio">
      <img
        class="brand-logo"
        src="/brand/zrm-horizontal-dark.svg"
        alt="ZRM, Zenith Rating Manager"
        width="160"
        height="40"
      />
    </a>
    <nav class:open={open} class="public-nav" aria-label="Navegación principal">
      <a href="/about" on:click={() => (open = false)}>Nosotros</a>
      <a href="/programs" on:click={() => (open = false)}>Programas</a>
      <a href="/admissions" on:click={() => (open = false)}>Admisiones</a>
      <a href="/news" on:click={() => (open = false)}>Noticias</a>
      <a href="/contact" on:click={() => (open = false)}>Contacto</a>
      {#if open}
        <a href={$session ? '/app' : '/login'} on:click={() => (open = false)}>
          {$session ? 'Mi portal' : 'Entrar al portal'}
        </a>
      {/if}
    </nav>
    <div class="public-actions">
      <a class="button nav-action" href={$session ? '/app' : '/login'}>
        {$session ? 'Mi portal' : 'Entrar al portal'}
      </a>
      <button
        class="button mobile-nav-toggle"
        aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={open}
        on:click={() => (open = !open)}
      >
        {open ? 'Cerrar' : 'Menú'}
      </button>
    </div>
  </div>
</header>
