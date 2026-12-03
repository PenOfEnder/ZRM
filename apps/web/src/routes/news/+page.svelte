<script lang="ts">
  import { api, post } from '$lib/api';
  import { session } from '$lib/session';
  import type { Post } from '$lib/types';
  import { formatDate } from '$lib/types';
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';
  export let data: { posts: Post[]; categories: { id: string; name: string; slug: string }[] };
  type Category = { id: string; name: string; slug: string };
  let posts: Post[] = data.posts;
  let categories: Category[] = data.categories;
  let selected = '';
  let error = '';
  async function load() {
    posts = (await api<{ posts: Post[] }>(`/api/posts${selected ? '?category=' + encodeURIComponent(selected) : ''}`)).posts;
  }
  async function filter(slug: string) {
    selected = slug;
    try {
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo filtrar.';
    }
  }
  async function like(item: Post) {
    if (!$session) {
      location.href = '/login';
      return;
    }
    try {
      const result = await post<{ liked: boolean; likeCount: number }>(`/api/posts/${item.id}/like`, {});
      posts = posts.map(x => (x.id === item.id ? { ...x, ...result } : x));
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo registrar tu reacción.';
    }
  }
</script>

<svelte:head>
  <title>Noticias · English Informatics Institute</title>
  <meta name="description" content="Noticias, eventos y convocatorias de English Informatics Institute." />
</svelte:head>

<PublicHeader />

<main class="news-page">
  <div class="news-head">
    <div class="filter-list">
      <button class:active={!selected} on:click={() => filter('')}>Todas</button>
      {#each categories as category}
        <button class:active={selected === category.slug} on:click={() => filter(category.slug)}>{category.name}</button>
      {/each}
    </div>
    <h1 class="news-title">Noticias y<br />avisos</h1>
  </div>

  {#if error}<div class="notice error" role="alert">{error}</div>{/if}

  {#if posts.length}
    <div class="news-list">
      {#each posts as item}
        <article class="news-row">
          <div class="news-meta tabular">
            <span>{formatDate(item.createdAt)}</span>
            <span>{item.categories.map(x => x.name).join(', ') || 'Comunidad'}</span>
            <span>{item.viewCount ?? 0} vistas</span>
          </div>
          <div class="news-body">
            <h2><a href={'/news/' + item.slug}>{item.title}</a></h2>
            <p>{item.excerpt}</p>
            <div class="news-actions">
              <a class="ed-link" href={'/news/' + item.slug}>Leer comunicado →</a>
              <button
                class="like-btn tabular"
                class:liked={item.liked}
                aria-label={item.liked ? 'Quitar me gusta' : 'Dar me gusta'}
                on:click={() => like(item)}
              >
                Me gusta ({item.likeCount})
              </button>
            </div>
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <div class="card empty">
      <strong>No hay publicaciones en esta categoría.</strong>
      Selecciona otra categoría o vuelve más tarde.
    </div>
  {/if}
</main>

<PublicFooter />

<style>
  .news-page { padding: clamp(4.5rem, 8vw, 7.5rem) var(--margin); background: var(--zrm-paper); }
  .news-head {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: end;
    margin-bottom: clamp(3.5rem, 6vw, 5.5rem);
  }
  .news-title {
    margin: 0;
    font-size: clamp(2.8rem, 6.2vw, 5.6rem);
    line-height: 0.94;
    letter-spacing: -0.045em;
  }
  .filter-list { display: flex; gap: 0.6rem; flex-wrap: wrap; }
  .filter-list button {
    border: 0;
    background: var(--zrm-ice-100);
    color: var(--zrm-navy-950);
    padding: 0.5rem 1rem;
    font-weight: 600;
    font-size: var(--step-small);
  }
  .filter-list button.active { background: var(--zrm-blue-700); color: #FFFFFF; }
  .news-list { display: grid; gap: 2rem; }
  .news-row {
    display: grid;
    grid-template-columns: 42% 58%;
    background: var(--zrm-ice-50);
    padding: clamp(1.6rem, 3.5vw, 2.6rem);
  }
  .news-meta {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    color: var(--zrm-steel-500);
    font-size: var(--step-small);
  }
  .news-body h2 { margin: 0 0 0.65rem; font-size: clamp(1.5rem, 2.4vw, 2.1rem); line-height: 1.08; }
  .news-body p { margin: 0 0 1.4rem; color: var(--zrm-ink-800); max-width: 54ch; }
  .news-actions { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  .ed-link { font-weight: 700; color: var(--zrm-blue-700); font-size: var(--step-small); }
  .like-btn {
    border: 0;
    background: var(--zrm-ice-100);
    color: var(--zrm-navy-950);
    padding: 0.45rem 0.9rem;
    font-size: var(--step-small);
    font-weight: 600;
  }
  .like-btn.liked { background: var(--zrm-danger-bg); color: var(--zrm-danger-600); }
  @media (max-width: 820px) {
    .news-head, .news-row { grid-template-columns: 1fr; gap: 1.2rem; }
  }
</style>
