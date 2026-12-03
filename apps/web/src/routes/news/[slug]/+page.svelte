<script lang="ts">
  import { post as postRequest } from '$lib/api';
  import { session } from '$lib/session';
  import type { Post } from '$lib/types';
  import { formatDate } from '$lib/types';
  import PublicHeader from '$lib/PublicHeader.svelte';
  import PublicFooter from '$lib/PublicFooter.svelte';
  export let data: { post: Post };
  let post: Post | null = data.post;
  let error = '';
  async function like() {
    if (!$session) {
      location.href = '/login';
      return;
    }
    if (!post) return;
    try {
      const result = await postRequest<{ liked: boolean; likeCount: number }>(`/api/posts/${post.id}/like`, {});
      post = { ...post, ...result };
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo registrar tu reacción.';
    }
  }
</script>

<svelte:head>
  <title>{post?.title || 'Noticia'} · English Informatics Institute</title>
  <meta name="description" content={post?.excerpt || 'Noticias de English Informatics Institute.'} />
</svelte:head>

<PublicHeader />

<main class="article-page">
  {#if error}
    <div class="notice error" role="alert">{error}</div>
  {:else if post}
    <article class="article-grid">
      <div class="article-side tabular">
        <a class="back" href="/news">← Volver a noticias</a>
        <p>{formatDate(post.createdAt)}</p>
        <p>{post.categories.map(x => x.name).join(', ') || 'Comunidad'}</p>
        <p>Por {post.authorName}</p>
        <p>{post.viewCount ?? 1} vistas</p>
        <button class="button" class:danger={post.liked} on:click={like} style="margin-top: 1rem;">
          Me gusta ({post.likeCount})
        </button>
      </div>

      <div class="article-main">
        <h1 class="h1" style="margin: 0 0 1.2rem;">{post.title}</h1>
        <p class="lead" style="margin: 0 0 2rem;">{post.excerpt}</p>
        <div class="article-body">{@html post.bodyHtml}</div>
      </div>
    </article>
  {/if}
</main>

<PublicFooter />

<style>
  .article-page { padding: clamp(4rem, 7vw, 6.5rem) var(--margin); background: var(--zrm-paper); }
  .article-grid {
    display: grid;
    grid-template-columns: 42% 58%;
    align-items: start;
  }
  .article-side {
    padding-right: 2rem;
    color: var(--zrm-steel-500);
    font-size: var(--step-small);
  }
  .article-side p { margin: 0.35rem 0; }
  .back {
    display: inline-block;
    color: var(--zrm-blue-700);
    font-weight: 700;
    margin-bottom: 1.5rem;
  }
  @media (max-width: 820px) {
    .article-grid { grid-template-columns: 1fr; gap: 2rem; }
    .article-side { padding-right: 0; }
  }
</style>
