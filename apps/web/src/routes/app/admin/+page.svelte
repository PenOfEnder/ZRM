<script lang="ts">
  const items = [
    { href: '/app/admin/users', title: 'Usuarios y perfiles 1:1', description: 'Cuentas institucionales y especialización atómica para estudiantes, docentes y administradores.' },
    { href: '/app/admin/academics', title: 'Periodos, materias y grupos', description: 'Configura planes de evaluación ponderada, umbrales de semáforo, grupos y cierres de periodo.' },
    { href: '/app/admin/groups', title: 'Inscripciones y sábanas', description: 'Inscribe alumnos verificando cupo máximo y supervisa la captura masiva de calificaciones.' },
    { href: '/app/admin/corrections', title: 'Correcciones de actas', description: 'Aprueba o rechaza solicitudes justificadas de cambio sobre calificaciones publicadas.' },
    { href: '/app/admin/news', title: 'CMS de noticias', description: 'Redacta comunicados sanitizados, asigna categorías y consulta métricas de vistas y reacciones.' },
    { href: '/app/admin/inquiries', title: 'Solicitudes web', description: 'Mensajes recibidos desde los formularios públicos de contacto y admisiones.' },
    { href: '/app/admin/audit', title: 'Auditoría JSONB + IP', description: 'Bitácora filtrable por tabla, acción y fechas con comparativa de valores anteriores y nuevos.' }
  ];
</script>

<svelte:head><title>Administración · Zenith Rating Manager</title></svelte:head>

<div class="adm-head">
  <p class="muted">Coordinación de Control Escolar · Apizaco y Puebla</p>
  <h1 class="h1" style="margin: 0;">Administración</h1>
</div>

<div class="adm-rows">
  {#each items as item}
    <a class="adm-row" href={item.href}>
      <h2>{item.title}</h2>
      <p>{item.description}</p>
      <span>Administrar →</span>
    </a>
  {/each}
</div>

<style>
  .adm-head {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
    margin-bottom: 3rem;
  }
  .adm-head p { margin: 0; }
  .adm-rows { display: grid; gap: 0.85rem; }
  .adm-row {
    display: grid;
    grid-template-columns: 32% 52% 16%;
    align-items: baseline;
    background: var(--zrm-ice-50);
    padding: 1.35rem 1.6rem;
    transition: background-color var(--t-hover) ease;
  }
  .adm-row:hover { background: var(--zrm-ice-100); }
  .adm-row h2 { margin: 0; font-size: 1.2rem; }
  .adm-row p { margin: 0; color: var(--zrm-steel-500); font-size: var(--step-small); }
  .adm-row span { text-align: right; color: var(--zrm-blue-700); font-weight: 700; font-size: var(--step-small); }
  @media (max-width: 820px) {
    .adm-head, .adm-row { grid-template-columns: 1fr; gap: 0.6rem; }
    .adm-row span { text-align: left; }
  }
</style>
