<script lang="ts">
  import { onMount } from 'svelte';
  import { Plus, Search, UserRoundCheck } from 'lucide-svelte';
  import { api, patch, post } from '$lib/api';
  import type { Campus, UserRecord } from '$lib/types';
  import { academicStatusLabel, formatDate, roleLabel } from '$lib/types';

  let users: UserRecord[] = [];
  let campuses: Campus[] = [];
  let error = '';
  let success = '';
  let busy = false;
  let showForm = false;

  let name = '';
  let email = '';
  let phone = '';
  let password = '';
  let role: UserRecord['role'] = 'student';
  let campusId = '';

  // 1:1 Specialization fields
  let enrollmentNumber = '';
  let academicStatus: 'enrolled' | 'graduated' | 'temporary_leave' | 'withdrawn' = 'enrolled';
  let birthDate = '';
  let guardianName = '';
  let guardianPhone = '';
  let employeeNumber = '';
  let specialty = 'Inglés e Informática';
  let title = 'Coordinación de Control Escolar';

  let filterRole = 'all';
  let filterCampus = 'all';
  let searchQuery = '';

  $: visible = users.filter(u => {
    if (filterRole !== 'all' && u.role !== filterRole) return false;
    if (filterCampus !== 'all' && u.campusId !== filterCampus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.enrollmentNumber ?? '').toLowerCase().includes(q) ||
        (u.employeeNumber ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function load() {
    const [uRes, cRes] = await Promise.all([
      api<{ users: UserRecord[] }>('/api/users'),
      api<{ campuses: Campus[] }>('/api/campuses')
    ]);
    users = uRes.users;
    campuses = cRes.campuses;
    if (!campusId && campuses[0]) campusId = campuses[0].id;
  }

  onMount(() => {
    load().catch(e => (error = e.message));
  });

  async function createUser() {
    busy = true;
    error = '';
    success = '';
    try {
      await post('/api/users', {
        name,
        email,
        phone: phone || null,
        password,
        role,
        campusId: campusId || null,
        ...(role === 'student'
          ? {
              enrollmentNumber: enrollmentNumber.trim() || null,
              academicStatus,
              birthDate: birthDate || null,
              guardianName: guardianName.trim() || null,
              guardianPhone: guardianPhone.trim() || null
            }
          : {}),
        ...(role === 'teacher'
          ? {
              employeeNumber: employeeNumber.trim() || null,
              specialty: specialty.trim() || 'Inglés e Informática'
            }
          : {}),
        ...(role === 'admin'
          ? {
              title: title.trim() || 'Coordinación de Control Escolar'
            }
          : {})
      });
      name = '';
      email = '';
      phone = '';
      password = '';
      enrollmentNumber = '';
      guardianName = '';
      guardianPhone = '';
      employeeNumber = '';
      showForm = false;
      success = 'Cuenta y perfil 1:1 creados atómicamente en transacción PostgreSQL.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo crear la cuenta.';
    } finally {
      busy = false;
    }
  }

  async function toggleActive(user: UserRecord) {
    if (!confirm(`${user.active ? 'Desactivar' : 'Activar'} la cuenta de ${user.name}?`)) return;
    error = '';
    success = '';
    try {
      await patch(`/api/users/${user.id}`, { active: !user.active });
      success = `Cuenta ${user.active ? 'desactivada (sesiones revocadas)' : 'activada'}.`;
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo actualizar la cuenta.';
    }
  }

  async function resetPassword(user: UserRecord) {
    const next = prompt(`Nueva contraseña para ${user.name} (mínimo 12 caracteres):`);
    if (next === null) return;
    if (next.length < 12) {
      error = 'La contraseña debe tener al menos 12 caracteres.';
      return;
    }
    error = '';
    success = '';
    try {
      await patch(`/api/users/${user.id}`, { password: next });
      success = 'Contraseña actualizada; se revocaron sus sesiones activas.';
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo actualizar la contraseña.';
    }
  }
</script>

<svelte:head><title>Usuarios 1:1 Multisede · Zenith Rating Manager</title></svelte:head>

<div class="page-heading">
  <div>
    <a class="small muted" href="/app/admin">← Administración</a>
    <span class="eyebrow" style="display: block; margin-top: .25rem;">RF-02 · IDENTIDAD, RBAC Y PERFILES 1:1</span>
    <h1 class="h1">Gestión de Usuarios Multisede</h1>
    <p class="muted">Administra cuentas y su especialización atómica 1:1 (Estudiante, Docente, Administrador) en Apizaco y Puebla.</p>
  </div>
  <button class="button primary" on:click={() => (showForm = !showForm)}>
    <Plus size={16} /> Alta de Usuario 1:1
  </button>
</div>

{#if error}<div class="notice error" role="alert" style="margin-bottom: 1rem;">{error}</div>{/if}
{#if success}<div class="notice success" role="status" style="margin-bottom: 1rem;">{success}</div>{/if}

{#if showForm}
  <form class="card" on:submit|preventDefault={createUser} style="margin-bottom: 1.4rem;">
    <h2 class="h3" style="margin-top: 0;">Alta transaccional de usuario + perfil especializado 1:1</h2>
    <div class="form-grid">
      <label class="field">
        Nombre completo (Nombre y Apellidos)
        <input class="input" bind:value={name} required minlength="2" placeholder="Ej. Valeria Méndez Torres" />
      </label>
      <label class="field">
        Correo institucional
        <input class="input" type="email" bind:value={email} required placeholder="valeria.mendez@englishinformatics.edu.mx" />
      </label>
      <label class="field">
        Rol RBAC
        <select class="select" bind:value={role}>
          <option value="student">Estudiante (1:1 tabla students)</option>
          <option value="teacher">Docente (1:1 tabla teachers)</option>
          <option value="admin">Administrador (1:1 tabla administrators)</option>
        </select>
      </label>
      <label class="field">
        Sede / Plantel
        <select class="select" bind:value={campusId}>
          {#each campuses as campus}<option value={campus.id}>{campus.name} — {campus.city}</option>{/each}
        </select>
      </label>
      <label class="field">
        Teléfono personal
        <input class="input font-mono" bind:value={phone} maxlength="25" placeholder="241 112 3344" />
      </label>
      <label class="field">
        Contraseña inicial (Argon2id)
        <input class="input" type="password" bind:value={password} minlength="12" autocomplete="new-password" required />
        <span class="small muted">Mínimo 12 caracteres.</span>
      </label>

      {#if role === 'student'}
        <label class="field">
          Matrícula (opcional, se autogenera si se deja vacía)
          <input class="input font-mono" bind:value={enrollmentNumber} placeholder="ZRM-2601" />
        </label>
        <label class="field">
          Estado académico
          <select class="select" bind:value={academicStatus}>
            <option value="enrolled">Inscrito</option>
            <option value="graduated">Egresado</option>
            <option value="temporary_leave">Baja temporal</option>
            <option value="withdrawn">Baja definitiva</option>
          </select>
        </label>
        <label class="field">
          Fecha de nacimiento
          <input class="input font-mono" type="date" bind:value={birthDate} />
        </label>
        <label class="field">
          Nombre de tutor(a)
          <input class="input" bind:value={guardianName} placeholder="Nombre del padre o tutor" />
        </label>
        <label class="field">
          Teléfono de tutor(a)
          <input class="input font-mono" bind:value={guardianPhone} placeholder="241 000 0000" />
        </label>
      {:else if role === 'teacher'}
        <label class="field">
          Número de empleado (opcional, se autogenera)
          <input class="input font-mono" bind:value={employeeNumber} placeholder="EMP-2026-01" />
        </label>
        <label class="field">
          Especialidad académica
          <input class="input" bind:value={specialty} placeholder="Certificación Cambridge C1 / Redes" />
        </label>
      {:else}
        <label class="field full">
          Cargo administrativo
          <input class="input" bind:value={title} placeholder="Coordinación de Control Escolar" />
        </label>
      {/if}
    </div>
    <div style="display: flex; justify-content: flex-end; gap: .6rem; margin-top: 1.2rem;">
      <button class="button" type="button" on:click={() => (showForm = false)}>Cancelar</button>
      <button class="button primary" disabled={busy}>Crear usuario y perfil 1:1</button>
    </div>
  </form>
{/if}

<div class="user-toolbar card" style="margin-bottom: 1rem;">
  <label class="field" style="flex: 1; min-width: 220px;">
    Buscar por nombre, correo, matrícula o núm. empleado
    <div style="position: relative;">
      <input class="input" bind:value={searchQuery} placeholder="Buscar…" />
    </div>
  </label>
  <label class="field" style="min-width: 170px;">
    Filtrar por rol
    <select class="select" bind:value={filterRole}>
      <option value="all">Todos los roles</option>
      <option value="student">Estudiantes</option>
      <option value="teacher">Docentes</option>
      <option value="admin">Administradores</option>
    </select>
  </label>
  <label class="field" style="min-width: 170px;">
    Filtrar por sede
    <select class="select" bind:value={filterCampus}>
      <option value="all">Todas las sedes</option>
      {#each campuses as campus}<option value={campus.id}>{campus.name}</option>{/each}
    </select>
  </label>
</div>

{#if visible.length}
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th>Usuario / Correo</th>
          <th>Rol RBAC</th>
          <th>Identificador 1:1 / Especialidad</th>
          <th>Sede</th>
          <th>Estado</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        {#each visible as user}
          <tr>
            <td>
              <strong>{user.name}</strong>
              <br /><span class="small muted">{user.email}</span>
              {#if user.phone}<br /><span class="font-mono small muted">Tel: {user.phone}</span>{/if}
            </td>
            <td>
              <span class="badge info">{roleLabel[user.role]}</span>
            </td>
            <td>
              {#if user.role === 'student'}
                <span class="font-mono" style="font-weight: 600; color: var(--zrm-navy-950);">{user.enrollmentNumber || '—'}</span>
                <br />
                <span class="small muted">
                  {academicStatusLabel[user.academicStatus || 'enrolled']}
                  {#if user.guardianName} · Tutor: {user.guardianName}{/if}
                </span>
              {:else if user.role === 'teacher'}
                <span class="font-mono" style="font-weight: 600; color: var(--zrm-navy-950);">{user.employeeNumber || '—'}</span>
                <br /><span class="small muted">{user.specialty || 'Inglés e Informática'}</span>
              {:else}
                <strong>{user.title || 'Control Escolar'}</strong>
              {/if}
            </td>
            <td>{user.campusName || 'Apizaco'}</td>
            <td>
              <span class:success={user.active} class:danger={!user.active} class="badge">
                {user.active ? 'ACTIVO' : 'BAJA LÓGICA'}
              </span>
              {#if user.lastLoginAt}
                <br /><span class="small muted" style="font-size: .7rem;">Acceso: {formatDate(user.lastLoginAt)}</span>
              {/if}
            </td>
            <td>
              <div class="row-actions">
                <button class="button" on:click={() => resetPassword(user)}>Cambiar clave</button>
                <button class="button" on:click={() => toggleActive(user)}>{user.active ? 'Desactivar' : 'Reactivar'}</button>
              </div>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="card empty">
    <UserRoundCheck size={30} style="margin: auto auto .6rem;" />
    <strong>No se encontraron usuarios con esos filtros.</strong>
    Ajusta la búsqueda o registra una nueva cuenta 1:1.
  </div>
{/if}

<style>
  .user-toolbar { display: flex; align-items: flex-end; gap: 1rem; flex-wrap: wrap; }
  .row-actions { display: flex; gap: .4rem; flex-wrap: wrap; }
  .row-actions .button { font-size: .76rem; padding: .38rem .65rem; min-height: 34px; }
</style>
