<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api';
  import type { Post } from '$lib/types';
  import { computeClientSemaphore, formatDate } from '$lib/types';
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';

  let latest: Post[] = [];
  let activeFilter: 'all' | 'academic' | 'campuses' = 'all';

  // The One Live Thing: Interactive Weighted Kárdex Simulator (ING-B2: 30% + 30% + 40% = 100%)
  let scoreP1 = 9.0;
  let scoreP2 = 8.6;
  let scoreFinal = 9.4;
  let includeFinal = true;
  let customGreen = 8.0;
  let customPass = 6.0;

  $: simEvalPercent = includeFinal ? 100 : 60;
  $: simAccumulated =
    Math.round(((scoreP1 * 30 + scoreP2 * 30 + (includeFinal ? scoreFinal * 40 : 0)) / 100 + Number.EPSILON) * 100) / 100;
  $: simEffectiveAvg = includeFinal
    ? simAccumulated
    : Math.round(((scoreP1 * 30 + scoreP2 * 30) / 60 + Number.EPSILON) * 100) / 100;
  $: simSemaphore = computeClientSemaphore(simEffectiveAvg, customPass, customGreen);

  // 135 squares for the "Many into one" inline SVG diagram (scatter -> ribbon -> ordered grid)
  const scatterSquares = Array.from({ length: 45 }, (_, i) => {
    const col = i % 9;
    const row = Math.floor(i / 9);
    const jitterX = ((i * 37) % 23) - 11;
    const jitterY = ((i * 53) % 31) - 15;
    return {
      x: 22 + col * 36 + jitterX,
      y: 28 + row * 40 + jitterY,
      tone: i % 2 === 0 ? '#2A72B8' : '#64748B'
    };
  });

  const ribbonSquares = Array.from({ length: 45 }, (_, i) => {
    const col = i % 15;
    const row = Math.floor(i / 15);
    return {
      x: 378 + col * 21,
      y: 96 + row * 18,
      tone: '#0F828C'
    };
  });

  const orderedSquares = Array.from({ length: 45 }, (_, i) => {
    const col = i % 9;
    const row = Math.floor(i / 9);
    return {
      x: 736 + col * 36,
      y: 44 + row * 34,
      tone: '#1AB2BF'
    };
  });

  onMount(async () => {
    try {
      latest = (await api<{ posts: Post[] }>('/api/posts')).posts.slice(0, 3);
    } catch {}
  });
</script>

<svelte:head>
  <title>Zenith Rating Manager · English Informatics Institute</title>
  <meta
    name="description"
    content="Control escolar, Sábana Digital y Kárdex móvil en tiempo real para English Informatics Institute en Apizaco y Puebla."
  />
</svelte:head>

<PublicHeader />

<main>
  <!-- HERO: Mosaic masthead (top 52%), title on 42% axis -->
  <section class="ed-hero">
    <div class="ed-masthead" aria-label="Mosaico arquitectónico de English Informatics">
      <div class="mosaic-cell mosaic-span-col">
        <img
          class="mosaic-drift"
          src="https://picsum.photos/id/618/1600/1000?grayscale"
          width="1600"
          height="1000"
          fetchpriority="high"
          decoding="async"
          alt="Estructura arquitectónica de acero y cristal en blanco y negro"
        />
      </div>
      <div class="mosaic-cell mosaic-tile-navy">
        <img
          src="/brand/zrm-isotipo-dark.svg"
          width="68"
          height="68"
          alt="Isotipo El Vector Cenit a 45 grados"
          style="width: 68px; height: 68px;"
        />
      </div>
      <div class="mosaic-cell">
        <img
          src="https://picsum.photos/id/942/1200/900?grayscale"
          width="1200"
          height="900"
          decoding="async"
          alt="Volumen geométrico de concreto frente a cielo oscuro"
        />
      </div>
      <div class="mosaic-cell mosaic-tile-blue mosaic-span-row" aria-hidden="true"></div>
      <div class="mosaic-cell mosaic-only-desktop">
        <img
          src="https://picsum.photos/id/949/1200/900?grayscale"
          width="1200"
          height="900"
          decoding="async"
          alt="Atrio arquitectónico en espiral visto desde abajo"
        />
      </div>
      <div class="mosaic-cell mosaic-tile-teal" aria-hidden="true"></div>
      <div class="mosaic-cell mosaic-span-col mosaic-only-desktop">
        <img
          src="https://picsum.photos/id/193/1600/1000?grayscale"
          width="1600"
          height="1000"
          decoding="async"
          alt="Edificio académico de piedra frente a explanada"
        />
      </div>
      <div class="mosaic-cell mosaic-tile-ice mosaic-only-desktop" aria-hidden="true"></div>
    </div>

    <div class="ed-hero-lower">
      <div class="ed-hero-left" data-rise style="--i:1">
        <p class="ed-standfirst">
          Control escolar, Sábana Digital con doble verificación y Kárdex móvil para English Informatics en Apizaco y&nbsp;Puebla.
        </p>
        <div class="ed-hero-actions">
          <a class="button primary" href="/login">Entrar al portal</a>
          <a class="ed-text-link" href="/programs">Ver programas</a>
        </div>
      </div>

      <div class="ed-hero-axis">
        <h1 class="ed-hero-title lines">
          <span class="line"><span data-line style="--i:0">Cada nota,</span></span>
          <span class="line"><span data-line style="--i:1">al instante</span></span>
        </h1>
      </div>
    </div>
  </section>

  <!-- SECTION 1 (showcase): Two giant figures compared + The One Live Thing (data-ui) -->
  <section class="ed-showcase">
    <div class="ed-showcase-top">
      <h2 class="ed-section-title" data-reveal>De la lista<br />al Kárdex</h2>
      <p class="ed-axis-copy" data-reveal data-delay="80">
        En lugar de esperar a fin de semestre por una boleta impresa, cada rubro capturado por el docente calcula de inmediato el porcentaje evaluado, el promedio ponderado y el semáforo académico del estudiante.
      </p>
    </div>

    <div class="ed-specimens" aria-label="Comparación de escala de evaluación">
      <div class="ed-specimen" data-reveal>
        <div class="ed-specimen-crop">
          <span class="ed-specimen-giant tabular">6.00</span>
        </div>
        <p class="ed-specimen-caption">Umbral mínimo aprobatorio en seguimiento</p>
      </div>
      <div class="ed-specimen ed-specimen-invert" data-reveal data-delay="90">
        <div class="ed-specimen-crop">
          <span class="ed-specimen-giant tabular">9.10</span>
        </div>
        <p class="ed-specimen-caption">Acreditación destacada en Kárdex</p>
      </div>
    </div>

    <!-- THE ONE LIVE THING: Interactive Weighted Kárdex & Semaphore Simulator (data-ui) -->
    <div class="ed-live-stage">
      <div class="ed-live-intro" data-reveal>
        <h3 class="ed-subhead">Pruébalo en vivo</h3>
        <p class="ed-axis-copy">
          Ajusta las calificaciones de los tres rubros de <strong>Inglés Técnico B2</strong> o simula un semestre en curso para ver cómo responde el semáforo del Kárdex.
        </p>
      </div>

      <div class="zrm-live-widget" data-ui data-reveal data-delay="90" aria-label="Simulador interactivo de Kárdex ponderado">
        <div class="zrm-ui-header">
          <div>
            <span class="tabular zrm-ui-code">Matrícula ZRM-2601 · ING-B2 · Primavera 2026</span>
            <strong class="zrm-ui-course">Inglés Técnico Intermedio B2</strong>
          </div>
          <span class={`badge ${simSemaphore.color} tabular`}>
            {simEffectiveAvg.toFixed(2)} {simSemaphore.code} · {simSemaphore.label}
          </span>
        </div>

        <div class="zrm-ui-controls">
          <label class="zrm-ui-row">
            <span class="zrm-ui-label">
              <strong>Parcial 1</strong>
              <span class="tabular muted">Ponderación 30%</span>
            </span>
            <input
              type="range"
              min="0"
              max="10"
              step="0.1"
              bind:value={scoreP1}
              aria-label="Calificación Parcial 1"
            />
            <span class="tabular zrm-ui-score">{scoreP1.toFixed(2)}</span>
          </label>

          <label class="zrm-ui-row">
            <span class="zrm-ui-label">
              <strong>Parcial 2</strong>
              <span class="tabular muted">Ponderación 30%</span>
            </span>
            <input
              type="range"
              min="0"
              max="10"
              step="0.1"
              bind:value={scoreP2}
              aria-label="Calificación Parcial 2"
            />
            <span class="tabular zrm-ui-score">{scoreP2.toFixed(2)}</span>
          </label>

          <label class="zrm-ui-row" class:zrm-ui-disabled={!includeFinal}>
            <span class="zrm-ui-label">
              <strong>Proyecto Final</strong>
              <span class="tabular muted">Ponderación 40%</span>
            </span>
            <input
              type="range"
              min="0"
              max="10"
              step="0.1"
              bind:value={scoreFinal}
              disabled={!includeFinal}
              aria-label="Calificación Proyecto Final"
            />
            <span class="tabular zrm-ui-score">{includeFinal ? scoreFinal.toFixed(2) : '0.00'}</span>
          </label>
        </div>

        <div class="zrm-ui-footer">
          <label class="zrm-ui-toggle">
            <input type="checkbox" bind:checked={includeFinal} />
            <span>Incluir Proyecto Final (100% evaluado)</span>
          </label>
          <div class="zrm-ui-metrics tabular">
            <span>Evaluado: <strong>{simEvalPercent}%</strong></span>
            <span>Puntos: <strong>{simAccumulated.toFixed(2)} / 10</strong></span>
            <span>{includeFinal ? 'Promedio final' : 'Promedio parcial'}: <strong>{simEffectiveAvg.toFixed(2)}</strong></span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- SECTION 2 (how-it-works): Many into one (band on solid #0B1F3A Midnight Navy) -->
  <section class="ed-band">
    <div class="ed-band-head">
      <h2 class="ed-section-title ed-light-title" data-reveal>Tres filtros,<br />cero errores</h2>
      <p class="ed-band-copy" data-reveal data-delay="70">
        Ninguna calificación llega al Kárdex por accidente. La Sábana Digital agrupa las capturas dispersas del aula, exige doble confirmación docente y sella cada movimiento en PostgreSQL.
      </p>
    </div>

    <svg class="ed-diagram" data-reveal data-delay="120" viewBox="0 0 1080 240" role="img" aria-label="Diagrama de convergencia: captura dispersa, doble verificación y publicación ordenada en Kárdex">
      {#each scatterSquares as sq}
        <rect x={sq.x} y={sq.y} width="12" height="12" fill={sq.tone} />
      {/each}
      {#each ribbonSquares as sq}
        <rect x={sq.x} y={sq.y} width="12" height="12" fill={sq.tone} />
      {/each}
      {#each orderedSquares as sq}
        <rect x={sq.x} y={sq.y} width="12" height="12" fill={sq.tone} />
      {/each}
    </svg>

    <div class="ed-band-steps">
      <div class="ed-step" data-reveal>
        <h3 class="ed-subhead ed-cyan-text">Capturar</h3>
        <p>El docente registra o importa en Excel las notas del grupo entre 0.00 y 10.00 sobre rubros que suman hasta&nbsp;100%.</p>
      </div>
      <div class="ed-step" data-reveal data-delay="80">
        <h3 class="ed-subhead ed-cyan-text">Verificar</h3>
        <p>Un modal de dos pasos muestra la tabla comparativa de valores anteriores contra nuevos antes de abrir la transacción.</p>
      </div>
      <div class="ed-step" data-reveal data-delay="160">
        <h3 class="ed-subhead ed-cyan-text">Publicar</h3>
        <p>El Kárdex móvil actualiza el semáforo al instante y la bitácora guarda el diferencial JSONB con la IP de&nbsp;origen.</p>
      </div>
    </div>
  </section>

  <!-- SECTION 3 (list): Statement, table pushed right on 42% axis -->
  <section class="ed-list-section">
    <h2 class="ed-section-title ed-list-heading" data-reveal>Dos planteles,<br />seis niveles</h2>

    <div class="ed-list-grid">
      <div class="ed-list-photo" data-reveal>
        <img
          src="https://picsum.photos/id/1081/1000/1250?grayscale"
          width="1000"
          height="1250"
          loading="lazy"
          decoding="async"
          alt="Esquina escalonada de edificio académico moderno bajo cielo claro"
        />
        <p class="ed-photo-caption">Arquitectura académica · Apizaco y Puebla</p>
      </div>

      <div class="ed-table-right" data-reveal data-delay="90">
        <a class="ed-row" href="/programs">
          <span class="ed-row-kind">ING-A1 · A2</span>
          <span class="ed-row-place">Inglés Básico Comunicativo</span>
          <span class="ed-row-val tabular">30 / 30 / 40% →</span>
        </a>
        <a class="ed-row" href="/programs">
          <span class="ed-row-kind">ING-B1 · B2</span>
          <span class="ed-row-place">Inglés Técnico Intermedio</span>
          <span class="ed-row-val tabular">Verde ≥ 8.0 →</span>
        </a>
        <a class="ed-row" href="/programs">
          <span class="ed-row-kind">ING-C1</span>
          <span class="ed-row-place">Certificación Cambridge Avanzado</span>
          <span class="ed-row-val tabular">Cupo 25 →</span>
        </a>

        <a class="ed-row ed-row-group" href="/programs">
          <span class="ed-row-kind">INF-101</span>
          <span class="ed-row-place">Algoritmos y Bases de Datos</span>
          <span class="ed-row-val tabular">40 / 30 / 30% →</span>
        </a>
        <a class="ed-row" href="/programs">
          <span class="ed-row-kind">INF-202</span>
          <span class="ed-row-place">Redes y Sistemas Operativos</span>
          <span class="ed-row-val tabular">Verde ≥ 8.0 →</span>
        </a>
        <a class="ed-row" href="/programs">
          <span class="ed-row-kind">INF-305</span>
          <span class="ed-row-place">Desarrollo de Aplicaciones Web</span>
          <span class="ed-row-val tabular">Cupo 25 →</span>
        </a>

        <a class="ed-row ed-row-group" href="/admissions">
          <span class="ed-row-kind">Tlaxcala</span>
          <span class="ed-row-place">Plantel Apizaco · Av. 16 de Septiembre</span>
          <span class="ed-row-val">Admisiones →</span>
        </a>
        <a class="ed-row" href="/admissions">
          <span class="ed-row-kind">Puebla</span>
          <span class="ed-row-place">Plantel Puebla · Av. Juárez</span>
          <span class="ed-row-val">Admisiones →</span>
        </a>
      </div>
    </div>
  </section>

  <!-- SECTION 4 (work): One strip per chapter / news & community -->
  <section class="ed-strips-section">
    <div class="ed-strips-rail" data-reveal>
      <h2 class="ed-subhead">Comunidad</h2>
      <div class="ed-rail-filters">
        <button class:is-active={activeFilter === 'all'} on:click={() => (activeFilter = 'all')}>Todas</button>
        <button class:is-active={activeFilter === 'academic'} on:click={() => (activeFilter = 'academic')}>Académico</button>
        <button class:is-active={activeFilter === 'campuses'} on:click={() => (activeFilter = 'campuses')}>Planteles</button>
      </div>
    </div>

    <div class="ed-strips-list">
      {#if activeFilter === 'all' || activeFilter === 'academic'}
        <a class="ed-strip" data-reveal href={latest[0] ? `/news/${latest[0].slug}` : '/news'}>
          <div class="ed-strip-images">
            <img src="https://picsum.photos/id/620/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Puente arquitectónico blanco sobre agua gris" />
            <img src="https://picsum.photos/id/887/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Fachada modular de balcones repetidos" />
            <img src="https://picsum.photos/id/240/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Escalinata amplia de piedra junto a muro claro" />
            <img src="https://picsum.photos/id/618/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Cubierta reticular de acero y vidrio" />
          </div>
          <div class="ed-strip-meta">
            <strong>{latest[0]?.title || 'Apertura de Plataforma Zenith Rating Manager'}</strong>
            <span>Kárdex y Sábana Digital</span>
            <span class="tabular">{latest[0] ? formatDate(latest[0].createdAt) : 'Primavera 2026'}</span>
          </div>
        </a>
      {/if}

      {#if activeFilter === 'all' || activeFilter === 'campuses'}
        <a class="ed-strip" data-reveal data-delay="80" href="/admissions">
          <div class="ed-strip-images">
            <img src="https://picsum.photos/id/378/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Ventanales altos con vista a la ciudad" />
            <img src="https://picsum.photos/id/949/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Atrio circular iluminado con domo superior" />
            <img src="https://picsum.photos/id/193/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Patio académico frente a fachada histórica" />
            <img src="https://picsum.photos/id/1081/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Geometría escalonada en concreto blanco" />
          </div>
          <div class="ed-strip-meta">
            <strong>Convocatoria de Admisión Primavera–Otoño</strong>
            <span>Planteles Apizaco y Puebla</span>
            <span class="tabular">2026</span>
          </div>
        </a>
      {/if}

      {#if activeFilter === 'all' || activeFilter === 'academic'}
        <a class="ed-strip" data-reveal data-delay="160" href="/login">
          <div class="ed-strip-images">
            <img src="https://picsum.photos/id/942/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Estructura angular en alto contraste" />
            <img src="https://picsum.photos/id/620/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Perspectiva lineal sobre arco estructural" />
            <img src="https://picsum.photos/id/240/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Peldaños de cantera con luz lateral" />
            <img src="https://picsum.photos/id/887/900/600?grayscale" width="900" height="600" loading="lazy" decoding="async" alt="Retícula arquitectónica de ventanas" />
          </div>
          <div class="ed-strip-meta">
            <strong>Acceso Directo a Kárdex y Sábana Docente</strong>
            <span>Autenticación institucional RBAC</span>
            <span class="tabular">24/7</span>
          </div>
        </a>
      {/if}
    </div>
  </section>
</main>

<PublicFooter />

<style>
  /* ==========================================================================
     Strict 5-Step Typographic Scale for Landing Page:
     1. Hero Title: clamp(3.4rem, 7.6vw, 7.2rem)
     2. Section Title (h2): clamp(2.2rem, 4.0vw, 3.6rem)
     3. Subhead (h3): 1.35rem (21.6px)
     4. Body / Rows: 1.0625rem (17px)
     5. Small / Meta: 0.875rem (14px)
     ========================================================================== */
  .ed-hero-title {
    margin: 0;
    font-size: clamp(3.4rem, 7.6vw, 7.2rem);
    font-weight: 700;
    letter-spacing: -0.055em;
    line-height: 0.9;
    color: var(--zrm-navy-950);
  }
  .ed-section-title {
    margin: 0;
    font-size: clamp(2.2rem, 4vw, 3.6rem);
    line-height: 0.96;
    letter-spacing: -0.04em;
    color: var(--zrm-navy-950);
  }
  .ed-light-title { color: #FFFFFF; }
  .ed-subhead {
    margin: 0 0 0.5rem;
    font-size: 1.35rem;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--zrm-navy-950);
  }
  .ed-cyan-text { color: var(--zrm-cyan-400); }

  /* HERO — Mosaic masthead, title on 42% axis */
  .ed-hero {
    background: var(--zrm-paper);
    padding-bottom: clamp(4.5rem, 8vw, 7rem);
  }
  .ed-masthead {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    grid-template-rows: repeat(2, 24svh);
    width: 100%;
    background: var(--zrm-navy-950);
  }
  .mosaic-cell {
    position: relative;
    overflow: hidden;
    background: var(--zrm-navy-950);
  }
  .mosaic-cell > img:not([alt*='Isotipo']) {
    width: 100%;
    height: 100%;
    object-fit: cover;
    filter: grayscale(1) contrast(1.05);
  }
  @media (prefers-reduced-motion: no-preference) {
    .mosaic-drift {
      animation: hero-scale 16s var(--ease-soft) infinite alternate;
    }
  }
  @keyframes hero-scale {
    from { transform: scale(1); }
    to { transform: scale(1.08); }
  }
  .mosaic-span-col { grid-column: span 2; }
  .mosaic-span-row { grid-row: span 2; }
  .mosaic-tile-navy {
    background: var(--zrm-navy-950);
    display: grid;
    place-items: center;
  }
  .mosaic-tile-blue { background: var(--zrm-blue-700); }
  .mosaic-tile-teal { background: var(--zrm-teal-600); }
  .mosaic-tile-ice { background: var(--zrm-ice-100); }

  .ed-hero-lower {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
    padding: clamp(3rem, 6.5vw, 5.5rem) var(--margin) 0;
  }
  .ed-hero-left { padding-right: 2rem; }
  .ed-standfirst {
    font-size: 1.0625rem;
    line-height: 1.55;
    max-width: 32ch;
    margin: 0 0 1.6rem;
    color: var(--zrm-ink-800);
  }
  .ed-hero-actions {
    display: flex;
    align-items: center;
    gap: 1.25rem;
    flex-wrap: wrap;
  }
  .ed-text-link {
    font-size: 1.0625rem;
    font-weight: 700;
    color: var(--zrm-blue-700);
    text-decoration: underline;
    text-underline-offset: 0.22em;
  }

  /* SECTION 1 — showcase */
  .ed-showcase {
    background: var(--zrm-ice-50);
    padding: clamp(5.5rem, 10vw, 9.5rem) var(--margin);
  }
  .ed-showcase-top {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
    margin-bottom: clamp(3.5rem, 6vw, 5.5rem);
  }
  .ed-axis-copy {
    margin: 0;
    font-size: 1.0625rem;
    line-height: 1.6;
    max-width: 52ch;
    color: var(--zrm-ink-800);
  }
  .ed-specimens {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gutter);
    margin-bottom: clamp(3.5rem, 6vw, 5.5rem);
  }
  .ed-specimen {
    background: var(--zrm-paper);
    color: var(--zrm-navy-950);
    padding: 1.5rem 1.8rem 1.4rem;
    overflow: hidden;
  }
  .ed-specimen-invert {
    background: var(--zrm-navy-950);
    color: #FFFFFF;
  }
  .ed-specimen-crop {
    height: clamp(95px, 14vw, 185px);
    overflow: hidden;
    margin-bottom: 1rem;
  }
  .ed-specimen-giant {
    display: block;
    font-size: clamp(115px, 21vw, 295px);
    font-weight: 800;
    line-height: 0.82;
    letter-spacing: -0.055em;
  }
  .ed-specimen-caption {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 600;
  }

  /* Live Kárdex Widget (data-ui) */
  .ed-live-stage {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
    row-gap: 1.5rem;
  }
  .ed-live-intro { padding-right: 2rem; }
  [data-ui].zrm-live-widget {
    background: var(--zrm-paper);
    border: 1px solid var(--zrm-mist-200);
    padding: 1.6rem;
  }
  [data-ui] .zrm-ui-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    flex-wrap: wrap;
    padding-bottom: 1.1rem;
    border-bottom: 1px solid var(--zrm-mist-200);
  }
  [data-ui] .zrm-ui-code {
    display: block;
    font-size: 0.875rem;
    color: var(--zrm-steel-500);
    font-weight: 600;
  }
  [data-ui] .zrm-ui-course {
    display: block;
    font-size: 1.35rem;
    color: var(--zrm-navy-950);
    margin-top: 0.2rem;
  }
  [data-ui] .zrm-ui-controls {
    display: grid;
    gap: 1rem;
    padding-block: 1.25rem;
  }
  [data-ui] .zrm-ui-row {
    display: grid;
    grid-template-columns: 180px 1fr 64px;
    align-items: center;
    gap: 1rem;
  }
  [data-ui] .zrm-ui-row.zrm-ui-disabled { opacity: 0.45; }
  [data-ui] .zrm-ui-label strong {
    display: block;
    font-size: 1.0625rem;
    color: var(--zrm-navy-950);
  }
  [data-ui] .zrm-ui-label span { font-size: 0.875rem; }
  [data-ui] .zrm-ui-row input[type='range'] {
    width: 100%;
    accent-color: var(--zrm-teal-600);
    cursor: pointer;
  }
  [data-ui] .zrm-ui-score {
    text-align: right;
    font-weight: 700;
    font-size: 1.0625rem;
    color: var(--zrm-navy-950);
  }
  [data-ui] .zrm-ui-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    padding-top: 1.1rem;
    border-top: 1px solid var(--zrm-mist-200);
    font-size: 0.875rem;
  }
  [data-ui] .zrm-ui-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font-weight: 600;
    cursor: pointer;
  }
  [data-ui] .zrm-ui-toggle input {
    width: 16px;
    height: 16px;
    accent-color: var(--zrm-blue-700);
  }
  [data-ui] .zrm-ui-metrics {
    display: flex;
    gap: 1.2rem;
    flex-wrap: wrap;
    color: var(--zrm-steel-500);
  }
  [data-ui] .zrm-ui-metrics strong { color: var(--zrm-navy-950); }

  /* SECTION 2 — how-it-works */
  .ed-band {
    background: var(--zrm-navy-950);
    color: #FFFFFF;
    padding: clamp(5.5rem, 10vw, 9.5rem) var(--margin);
  }
  .ed-band-head {
    max-width: 44ch;
    margin-bottom: 3rem;
  }
  .ed-band-copy {
    margin: 1rem 0 0;
    font-size: 1.0625rem;
    line-height: 1.6;
    color: #CBD5E1;
  }
  .ed-diagram {
    width: 100%;
    height: auto;
    display: block;
    margin-block: 2.5rem 3rem;
  }
  .ed-band-steps {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: clamp(1.5rem, 4vw, 4rem);
  }
  .ed-step p {
    margin: 0;
    font-size: 1.0625rem;
    line-height: 1.6;
    color: #CBD5E1;
    max-width: 36ch;
  }

  /* SECTION 3 — list */
  .ed-list-section {
    background: var(--zrm-paper);
    padding: clamp(5.5rem, 10vw, 9.5rem) var(--margin);
  }
  .ed-list-heading {
    margin: 0 0 clamp(3.5rem, 6vw, 5.5rem);
  }
  .ed-list-grid {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
  }
  .ed-list-photo {
    padding-right: 3rem;
  }
  .ed-list-photo img {
    width: 100%;
    max-width: 420px;
    aspect-ratio: 4 / 5;
    object-fit: cover;
    filter: grayscale(1) contrast(1.05);
    background: var(--zrm-ice-100);
  }
  .ed-photo-caption {
    margin: 0.65rem 0 0;
    font-size: 0.875rem;
    color: var(--zrm-steel-500);
  }
  .ed-table-right {
    display: grid;
    gap: 1.5rem;
  }
  .ed-row {
    display: grid;
    grid-template-columns: 120px 1fr auto;
    gap: 1rem;
    align-items: baseline;
    font-size: 1.0625rem;
    transition: color var(--t-hover) ease;
  }
  .ed-row-group { margin-top: 1.4rem; }
  .ed-row-kind { color: var(--zrm-steel-500); font-weight: 600; }
  .ed-row-place { color: var(--zrm-navy-950); font-weight: 600; }
  .ed-row-val { color: var(--zrm-blue-700); font-weight: 700; text-align: right; }
  @media (hover: hover) and (pointer: fine) {
    .ed-row:hover .ed-row-place,
    .ed-row:hover .ed-row-val {
      color: var(--zrm-teal-600);
    }
  }

  /* SECTION 4 — work */
  .ed-strips-section {
    background: var(--zrm-ice-50);
    padding: clamp(5.5rem, 10vw, 9.5rem) var(--margin);
    display: grid;
    grid-template-columns: 18% 82%;
    align-items: start;
  }
  .ed-strips-rail {
    position: sticky;
    top: 2rem;
    padding-right: 1.5rem;
  }
  .ed-rail-filters {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.45rem;
    margin-top: 1rem;
  }
  .ed-rail-filters button {
    border: 0;
    background: transparent;
    padding: 0.25rem 0;
    font-size: 1.0625rem;
    color: var(--zrm-steel-500);
    font-weight: 500;
  }
  .ed-rail-filters button.is-active {
    color: var(--zrm-navy-950);
    font-weight: 700;
    text-decoration: underline;
    text-decoration-color: var(--zrm-teal-600);
    text-underline-offset: 0.25em;
    text-decoration-thickness: 2px;
  }
  .ed-strips-list {
    display: grid;
    gap: 3rem;
  }
  .ed-strip {
    display: block;
    transition: opacity var(--t-hover) ease;
  }
  @media (hover: hover) and (pointer: fine) {
    .ed-strips-list:hover .ed-strip:not(:hover) {
      opacity: 0.55;
    }
  }
  .ed-strip-images {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    overflow: hidden;
  }
  .ed-strip-images img {
    height: 190px;
    width: 100%;
    object-fit: cover;
    filter: grayscale(1) contrast(1.05);
    background: var(--zrm-ice-100);
  }
  .ed-strip-meta {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1rem;
    margin-top: 0.65rem;
    font-size: 1.0625rem;
  }
  .ed-strip-meta strong { color: var(--zrm-navy-950); }
  .ed-strip-meta span { color: var(--zrm-steel-500); }

  /* Phone Composition (390px) */
  @media (max-width: 820px) {
    .ed-masthead {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows: repeat(2, 18svh);
    }
    .mosaic-only-desktop { display: none; }
    .ed-hero-lower {
      grid-template-columns: 1fr;
      gap: 1.5rem;
      padding-top: 2.2rem;
    }
    .ed-hero-axis { order: 1; }
    .ed-hero-left { order: 2; padding-right: 0; }
    .ed-hero-title { font-size: clamp(2.8rem, 12.5vw, 4.2rem); }

    .ed-showcase-top,
    .ed-live-stage,
    .ed-list-grid {
      grid-template-columns: 1fr;
      gap: 1.5rem;
    }
    .ed-specimens { grid-template-columns: 1fr; }
    .ed-specimen-crop { height: 21svh; }
    .ed-specimen-giant { font-size: 36vw; }
    [data-ui] .zrm-ui-row { grid-template-columns: 1fr 56px; }
    [data-ui] .zrm-ui-row input[type='range'] { grid-column: 1 / -1; order: 3; }

    .ed-band-steps { grid-template-columns: 1fr; gap: 1.8rem; }

    .ed-row { grid-template-columns: 1fr auto; row-gap: 0.2rem; }
    .ed-row-place { grid-column: 1 / -1; order: 2; }
    .ed-list-photo { padding-right: 0; width: 72%; margin-left: auto; }

    .ed-strips-section { grid-template-columns: 1fr; gap: 2rem; }
    .ed-strips-rail {
      position: static;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 1rem;
      padding-right: 0;
    }
    .ed-rail-filters { flex-direction: row; gap: 1rem; margin-top: 0; }
    .ed-strip-images {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .ed-strip-images img { height: 120px; }
    .ed-strip-meta span:nth-child(2) { display: none; }
  }
</style>
