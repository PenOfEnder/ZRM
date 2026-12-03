<footer class="ed-footer">
  <div class="ed-footer-top">
    <div class="ed-col" data-reveal>
      <p class="ed-col-title">Plantel Apizaco</p>
      <p>Av. 16 de Septiembre, Centro</p>
      <p>Apizaco, Tlaxcala · C.P. 90300</p>
      <p>Lun–Sáb 08:00–20:00</p>
    </div>
    <div class="ed-col" data-reveal data-delay="60">
      <p class="ed-col-title">Plantel Puebla</p>
      <p>Av. Juárez, Zona Esmeralda</p>
      <p>Puebla, Puebla · C.P. 72160</p>
      <p>Lun–Sáb 08:00–20:00</p>
    </div>
    <div class="ed-col" data-reveal data-delay="120">
      <p class="ed-col-title">Institución</p>
      <a href="/about">Nosotros</a>
      <a href="/programs">Programas</a>
      <a href="/admissions">Admisiones</a>
      <a href="/news">Noticias</a>
      <a href="/contact">Contacto</a>
    </div>
    <div class="ed-col" data-reveal data-delay="180">
      <p class="ed-col-title">Plataforma ZRM</p>
      <a href="/login">Entrar al portal</a>
      <a href="/estudiante/kardex">Kárdex estudiantil</a>
      <a href="/docente/grupos">Sábana docente</a>
      <a href="/admin/usuarios">Control escolar</a>
    </div>
  </div>

  <div class="ed-footer-spacer" aria-hidden="true"></div>

  <div class="ed-footer-bottom" data-reveal>
    <svg class="ed-wordmark" viewBox="0 0 1120 120" role="img" aria-label="ZENITH RATING">
      <text x="0" y="102" fill="currentColor" font-family="'Libre Franklin', sans-serif" font-weight="800" font-size="122" letter-spacing="-4">
        ZENITH RATING
      </text>
    </svg>
    <p class="ed-legal">
      © {new Date().getFullYear()} English Informatics Institute · Zenith Rating Manager (ZRM). Fotografías de arquitectura: Mika Ruusunen (#618), Carl Nenzen Loven (#942), Drew Patrick Miller (#949), Vadim Sherbakov (#193), Julien Moreau (#1081), Matthew Wiebe (#620), Roman Kraft (#887), Elisabetta Foco (#240), Charles Forerunner (#378) vía Unsplash.
    </p>
  </div>
</footer>

<style>
  .ed-footer {
    background: var(--zrm-navy-950);
    color: #FFFFFF;
    min-height: 92svh;
    padding: 2.8rem var(--margin) 1.8rem;
    display: grid;
    grid-template-rows: auto 1fr auto;
  }
  .ed-footer-top {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--gutter);
  }
  .ed-col {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    font-size: var(--step-body);
    color: #CBD5E1;
  }
  .ed-col-title {
    color: #FFFFFF;
    font-weight: 700;
    margin: 0 0 0.25rem;
  }
  .ed-col p { margin: 0; max-width: 34ch; }
  .ed-col a {
    color: #CBD5E1;
    transition: color var(--t-hover) ease;
  }
  @media (hover: hover) and (pointer: fine) {
    .ed-col a:hover { color: var(--zrm-cyan-400); }
  }
  .ed-footer-spacer { min-height: 16svh; }
  .ed-footer-bottom {
    display: grid;
    gap: 1.1rem;
  }
  .ed-wordmark {
    width: 100%;
    height: auto;
    display: block;
    color: #FFFFFF;
  }
  .ed-legal {
    margin: 0;
    font-size: var(--step-small);
    line-height: 1.55;
    color: #CBD5E1;
    max-width: 56ch;
  }
  @media (max-width: 720px) {
    .ed-footer { min-height: auto; padding-block: 2.5rem 1.5rem; }
    .ed-footer-top {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      row-gap: 2rem;
    }
    .ed-footer-spacer { min-height: 10svh; }
  }
</style>
