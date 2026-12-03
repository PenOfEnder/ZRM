<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import {
    BookOpen,
    ClipboardList,
    FileClock,
    GraduationCap,
    Home,
    LogOut,
    Newspaper,
    Phone,
    ScanSearch,
    Settings2,
    UsersRound
  } from 'lucide-svelte';
  import { session, sessionReady, refreshSession } from '$lib/session';
  import { patch, post } from '$lib/api';
  import { roleLabel } from '$lib/types';

  let editingPhone = false;
  let phoneInput = '';
  let phoneSaving = false;

  $: if ($sessionReady && !$session) goto('/login');
  $: if ($sessionReady && $session) {
    const path = $page.url.pathname;
    if (
      (path.startsWith('/app/admin') && $session.role !== 'admin') ||
      (path.startsWith('/app/teacher') && $session.role !== 'teacher') ||
      (path.startsWith('/app/student') && $session.role !== 'student') ||
      (path.startsWith('/app/gradebook') && !['admin', 'teacher'].includes($session.role))
    ) {
      goto('/app');
    }
  }

  async function logout() {
    try {
      await post('/api/auth/logout', {});
    } finally {
      session.set(null);
      goto('/login');
    }
  }

  function openPhoneModal() {
    phoneInput = ($session as { phone?: string | null })?.phone ?? '';
    editingPhone = true;
  }

  async function savePhone() {
    phoneSaving = true;
    try {
      await patch('/api/auth/profile', { phone: phoneInput.trim() || null });
      await refreshSession();
      editingPhone = false;
    } finally {
      phoneSaving = false;
    }
  }
</script>

{#if !$sessionReady}
  <div class="loading">Inicializando sesión institucional ZRM…</div>
{:else if $session}
  <div class="app-shell">
    <aside class="app-sidebar">
      <a class="brand" href="/app" aria-label="Zenith Rating Manager">
        <img
          class="brand-logo brand-full"
          src="/brand/zrm-horizontal-dark.svg"
          alt="ZRM — Zenith Rating Manager"
          width="156"
          height="39"
        />
        <img
          class="brand-logo brand-compact"
          src="/brand/zrm-isotipo-dark.svg"
          alt="ZRM"
          width="36"
          height="36"
          style="display: none;"
        />
      </a>
      <div class="app-nav-label">NÚCLEO ACADÉMICO</div>
      <nav class="app-nav" aria-label="Portal">
        <a href="/app" class:active={$page.url.pathname === '/app'}>
          <Home size={18} /><span>Resumen</span>
        </a>
        {#if $session.role === 'admin'}
          <a href="/app/admin" class:active={$page.url.pathname === '/app/admin'}>
            <Settings2 size={18} /><span>Panel General</span>
          </a>
          <a href="/app/admin/users" class:active={$page.url.pathname.startsWith('/app/admin/users')}>
            <UsersRound size={18} /><span>Usuarios 1:1</span>
          </a>
          <a href="/app/admin/academics" class:active={$page.url.pathname.startsWith('/app/admin/academics') || $page.url.pathname.startsWith('/app/admin/groups')}>
            <BookOpen size={18} /><span>Académico</span>
          </a>
          <a href="/app/admin/corrections" class:active={$page.url.pathname.startsWith('/app/admin/corrections')}>
            <ScanSearch size={18} /><span>Correcciones</span>
          </a>
          <a href="/app/admin/news" class:active={$page.url.pathname.startsWith('/app/admin/news')}>
            <Newspaper size={18} /><span>CMS Noticias</span>
          </a>
          <a href="/app/admin/audit" class:active={$page.url.pathname.startsWith('/app/admin/audit')}>
            <FileClock size={18} /><span>Auditoría JSONB</span>
          </a>
        {:else if $session.role === 'teacher'}
          <a
            href="/app/teacher"
            class:active={$page.url.pathname.startsWith('/app/teacher') || $page.url.pathname.startsWith('/app/gradebook')}
          >
            <ClipboardList size={18} /><span>Mis Grupos y Sábana</span>
          </a>
        {:else}
          <a href="/app/student" class:active={$page.url.pathname.startsWith('/app/student')}>
            <GraduationCap size={18} /><span>Kárdex en Tiempo Real</span>
          </a>
        {/if}
        <a href="/news"><Newspaper size={18} /><span>Comunidad</span></a>
        <a href="/"><BookOpen size={18} /><span>Sitio Público</span></a>
      </nav>
      <div class="app-profile">
        <strong>{$session.name}</strong>
        <span class="role-tag">{roleLabel[$session.role]}</span>
        <div style="display: flex; gap: .5rem; margin-top: .75rem; flex-wrap: wrap;">
          <button
            class="button ghost"
            type="button"
            on:click={openPhoneModal}
            style="color: #CBD5E1; padding: .35rem .5rem; min-height: 32px; font-size: .78rem;"
          >
            <Phone size={14} /> Teléfono
          </button>
          <button
            class="button ghost"
            type="button"
            on:click={logout}
            style="color: #FCA5A5; padding: .35rem .5rem; min-height: 32px; font-size: .78rem;"
          >
            <LogOut size={14} /> Salir
          </button>
        </div>
      </div>
    </aside>
    <div class="app-main">
      <header class="app-topbar">
        <div class="small muted">
          <span class="topbar-school">ENGLISH INFORMATICS INSTITUTE <span aria-hidden="true">/</span> </span>
          <span class="font-mono" style="font-size: .78rem; color: var(--zrm-navy-950); font-weight: 600;">
            ZENITH RATING MANAGER
          </span>
        </div>
        <div class="small" style="display: flex; align-items: center; gap: .6rem;">
          <strong class="topbar-name">{$session.name}</strong>
          <span class="badge info">{roleLabel[$session.role]}</span>
        </div>
      </header>
      <main class="app-content"><slot /></main>
    </div>
  </div>
{/if}

{#if editingPhone}
  <div class="modal-backdrop" role="presentation" style="position: fixed; inset: 0; z-index: 100; background: rgba(11,31,58,0.65); display: grid; place-items: center; padding: 1rem;">
    <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="phone-modal-title" style="width: min(100%, 420px);">
      <h2 id="phone-modal-title" class="h3" style="margin-top: 0;">Actualizar teléfono de contacto</h2>
      <p class="small muted">Permiso RBAC: edición de número telefónico personal.</p>
      <form on:submit|preventDefault={savePhone} class="stack" style="margin-top: 1rem;">
        <label class="field">
          Teléfono (10 dígitos o internacional)
          <input class="input font-mono" bind:value={phoneInput} maxlength="25" placeholder="241 123 4567" />
        </label>
        <div style="display: flex; justify-content: flex-end; gap: .6rem;">
          <button class="button" type="button" on:click={() => (editingPhone = false)}>Cancelar</button>
          <button class="button primary" type="submit" disabled={phoneSaving}>Guardar</button>
        </div>
      </form>
    </div>
  </div>
{/if}
