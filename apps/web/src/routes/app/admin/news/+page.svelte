<script lang="ts">
  import { onMount } from 'svelte';
  import { Eye, Heart, Newspaper, Plus } from 'lucide-svelte';
  import { api, patch, post } from '$lib/api';
  import type { Post } from '$lib/types';
  import { formatDate } from '$lib/types';

  type Category = { id: string; name: string; slug: string };
  let posts: Post[] = [];
  let categories: Category[] = [];
  let stats = { posts: 0, likes: 0, views: 0, inquiries: 0 };
  let error = '';
  let success = '';
  let busy = false;
  let showForm = false;
  let editing: Post | null = null;

  let title = '';
  let excerpt = '';
  let bodyHtml = '<p></p>';
  let status: 'draft' | 'published' | 'archived' = 'published';
  let categoryIds: string[] = [];
  let newCategory = '';
  let editor: HTMLDivElement;

  const statusLabel: Record<string, string> = {
    draft: 'BORRADOR',
    published: 'PUBLICADO',
    archived: 'ARCHIVADO'
  };

  async function load() {
    const [postResult, categoryResult, statResult] = await Promise.all([
      api<{ posts: Post[] }>('/api/posts?includeDrafts=true'),
      api<{ categories: Category[] }>('/api/categories'),
      api<typeof stats>('/api/admin/content-stats')
    ]);
    posts = postResult.posts;
    categories = categoryResult.categories;
    stats = statResult;
  }

  onMount(() => {
    load().catch(e => (error = e.message));
  });

  function reset() {
    editing = null;
    title = '';
    excerpt = '';
    bodyHtml = '<p></p>';
    status = 'published';
    categoryIds = [];
    showForm = false;
  }

  function edit(item: Post) {
    editing = item;
    title = item.title;
    excerpt = item.excerpt;
    bodyHtml = item.bodyHtml;
    status = item.status ?? (item.published ? 'published' : 'draft');
    categoryIds = item.categories.map(x => x.id);
    showForm = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function command(name: string, value?: string) {
    editor?.focus();
    document.execCommand(name, false, value);
    bodyHtml = editor?.innerHTML || bodyHtml;
  }

  function link() {
    const url = prompt('URL del enlace (https://...)');
    if (url && /^https?:\/\//.test(url)) command('createLink', url);
  }

  function pastePlain(event: ClipboardEvent) {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData?.getData('text/plain') || '');
  }

  function toggleCategory(id: string) {
    categoryIds = categoryIds.includes(id) ? categoryIds.filter(x => x !== id) : [...categoryIds, id];
  }

  async function save() {
    busy = true;
    error = '';
    success = '';
    try {
      const data = { title, excerpt, bodyHtml, status, published: status === 'published', categoryIds };
      if (editing) await patch(`/api/posts/${editing.id}`, data);
      else await post('/api/posts', data);
      success = editing ? 'Publicación actualizada y sanitizada.' : 'Publicación creada.';
      reset();
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo guardar la publicación.';
    } finally {
      busy = false;
    }
  }

  async function addCategory() {
    error = '';
    success = '';
    try {
      await post('/api/categories', { name: newCategory });
      newCategory = '';
      success = 'Categoría registrada.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo crear la categoría.';
    }
  }
</script>

<svelte:head><title>CMS Noticias · Zenith Rating Manager</title></svelte:head>

<div class="page-heading">
  <div>
    <a class="small muted" href="/app/admin">← Administración</a>
    <span class="eyebrow" style="display: block; margin-top: .25rem;">RF-07 · PORTAL INSTITUCIONAL Y COMUNIDAD</span>
    <h1 class="h1">CMS de Noticias y Eventos</h1>
    <p class="muted">Editor WYSIWYG con sanitización HTML contra XSS, flujo de estados (`borrador`, `publicado`, `archivado`) y métricas de vistas/likes.</p>
  </div>
  <button class="button primary" on:click={() => { reset(); showForm = true; }}>
    <Plus size={16} /> Nueva publicación
  </button>
</div>

<div class="stat-grid" style="margin-bottom: 1.8rem;">
  <div class="stat-card"><span>PUBLICACIONES</span><strong>{stats.posts}</strong></div>
  <div class="stat-card"><span>VISTAS ACUMULADAS</span><strong>{stats.views ?? 0}</strong></div>
  <div class="stat-card"><span>REACCIONES (LIKES)</span><strong>{stats.likes}</strong></div>
  <div class="stat-card"><span>SOLICITUDES WEB</span><strong>{stats.inquiries}</strong></div>
</div>

{#if error}<div class="notice error" role="alert" style="margin-bottom: 1rem;">{error}</div>{/if}
{#if success}<div class="notice success" role="status" style="margin-bottom: 1rem;">{success}</div>{/if}

{#if showForm}
  <form class="card editor-form" on:submit|preventDefault={save}>
    <div class="editor-heading">
      <div>
        <h2 class="h2">{editing ? 'Editar publicación' : 'Nueva publicación institucional'}</h2>
        <p class="muted small">El contenido HTML se sanitiza en servidor antes de persistirse en PostgreSQL.</p>
      </div>
      <button class="button" type="button" on:click={reset}>Cerrar</button>
    </div>
    <div class="form-grid">
      <label class="field">
        Título del comunicado
        <input class="input" bind:value={title} minlength="5" maxlength="180" required placeholder="Convocatoria de Certificación Cambridge" />
      </label>
      <label class="field">
        Estado de publicación (`estado_publicacion`)
        <select class="select font-mono" bind:value={status}>
          <option value="draft">borrador (oculto al público)</option>
          <option value="published">publicado (visible en portal)</option>
          <option value="archived">archivado (histórico)</option>
        </select>
      </label>
      <label class="field full">
        Resumen ejecutivo
        <textarea class="textarea" bind:value={excerpt} maxlength="400" placeholder="Síntesis para las tarjetas de noticias"></textarea>
      </label>
      <div class="full">
        <span class="field">Cuerpo de la publicación (Editor WYSIWYG sanitizado)</span>
        <div class="editor-toolbar" aria-label="Herramientas de formato">
          <button type="button" title="Negritas" on:click={() => command('bold')}><strong>B</strong></button>
          <button type="button" title="Cursivas" on:click={() => command('italic')}><em>I</em></button>
          <button type="button" title="Subtítulo H2" on:click={() => command('formatBlock', 'h2')}>H2</button>
          <button type="button" title="Lista" on:click={() => command('insertUnorderedList')}>Lista</button>
          <button type="button" title="Enlace" on:click={link}>Enlace</button>
        </div>
        <div
          class="rich-editor"
          contenteditable="true"
          role="textbox"
          aria-multiline="true"
          aria-label="Contenido de la publicación"
          bind:this={editor}
          bind:innerHTML={bodyHtml}
          on:paste={pastePlain}
        ></div>
      </div>
      <div class="full">
        <span class="field">Categorías M:N (`publicacion_categorias`)</span>
        <div class="category-choices">
          {#each categories as category}
            <label>
              <input type="checkbox" checked={categoryIds.includes(category.id)} on:change={() => toggleCategory(category.id)} />
              {category.name}
            </label>
          {/each}
        </div>
      </div>
    </div>
    <div class="form-actions">
      <button class="button" type="button" on:click={reset}>Cancelar</button>
      <button class="button primary" disabled={busy}>{editing ? 'Guardar cambios' : 'Crear publicación'}</button>
    </div>
  </form>
{/if}

<div class="section-title">
  <h2 class="h2">Catálogo de Publicaciones</h2>
  <a href="/news" class="small" style="color: var(--zrm-blue-700); font-weight: 600;">Abrir portal de noticias →</a>
</div>

{#if posts.length}
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th>Publicación / Categorías</th>
          <th>Fecha</th>
          <th>Estado</th>
          <th>Vistas</th>
          <th>Likes</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        {#each posts as item}
          {@const st = item.status ?? (item.published ? 'published' : 'draft')}
          <tr>
            <td>
              <strong>{item.title}</strong>
              <br /><span class="small muted">{item.categories.map(x => x.name).join(', ') || 'Institucional'}</span>
            </td>
            <td class="font-mono">{formatDate(item.createdAt)}</td>
            <td>
              <span class:success={st === 'published'} class:warning={st === 'draft'} class:info={st === 'archived'} class="badge">
                {statusLabel[st] || st}
              </span>
            </td>
            <td class="font-mono"><Eye size={13} style="display:inline; vertical-align:middle;" /> {item.viewCount ?? 0}</td>
            <td class="font-mono"><Heart size={13} style="display:inline; vertical-align:middle;" /> {item.likeCount}</td>
            <td><button class="button" on:click={() => edit(item)}>Editar</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="card empty">
    <Newspaper size={30} style="margin: auto auto .5rem;" />
    <strong>Aún no hay publicaciones registradas.</strong>
    Publica la primera noticia para la comunidad de English Informatics.
  </div>
{/if}

<div class="card" style="margin-top: 1.8rem;">
  <h2 class="h3" style="margin-top: 0;">Categorías Institucionales</h2>
  <p class="small muted">{categories.map(x => x.name).join(' · ') || 'Sin categorías.'}</p>
  <form class="category-form" on:submit|preventDefault={addCategory}>
    <input class="input" bind:value={newCategory} minlength="2" maxlength="60" placeholder="Nueva categoría (ej. Certificaciones)" required />
    <button class="button primary" type="submit"><Plus size={16} /> Añadir</button>
  </form>
</div>

<style>
  .editor-form { margin-bottom: 2rem; }
  .editor-heading, .section-title { display: flex; justify-content: space-between; align-items: start; gap: 1rem; margin-bottom: 1rem; }
  .editor-heading h2, .section-title h2 { margin: 0 0 .3rem; }
  .editor-heading p { margin: 0; }
  .editor-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: .25rem;
    margin-top: .4rem;
    padding: .35rem;
    background: var(--zrm-ice-50);
    border: 1px solid var(--zrm-mist-200);
    border-bottom: 0;
    border-radius: 6px 6px 0 0;
  }
  .editor-toolbar button { border: 0; background: transparent; padding: .35rem .6rem; border-radius: 4px; font-size: .82rem; }
  .editor-toolbar button:hover { background: var(--zrm-mist-200); }
  .rich-editor {
    min-height: 210px;
    padding: 1rem;
    background: var(--zrm-paper);
    border: 1px solid var(--zrm-mist-200);
    border-radius: 0 0 6px 6px;
    line-height: 1.6;
  }
  .rich-editor:focus { outline: none; border-color: var(--zrm-blue-700); }
  .category-choices { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .5rem; }
  .category-choices label {
    background: var(--zrm-ice-50);
    border: 1px solid var(--zrm-mist-200);
    padding: .45rem .75rem;
    border-radius: 6px;
    font-size: .84rem;
  }
  .category-choices input { accent-color: var(--zrm-blue-700); }
  .form-actions { display: flex; justify-content: end; gap: .6rem; margin-top: 1.3rem; }
  .category-form { display: flex; gap: .6rem; max-width: 420px; }
  @media (max-width: 650px) { .editor-heading { flex-direction: column; } }
</style>
