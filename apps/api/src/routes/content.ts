import { and, count, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import sanitizeHtml from 'sanitize-html';
import { z } from 'zod';
import { db } from '../db/index.js';
import { categories, inquiries, postCategories, postLikes, posts, users } from '../db/schema.js';
import { ApiError, currentUser, parse, recordAudit, requireUser, slugify, uuid } from '../lib/http.js';

const postInput = z.object({
  title: z.string().min(5).max(180),
  excerpt: z.string().max(400).default(''),
  bodyHtml: z.string().min(10).max(100000),
  imageUrl: z.string().max(500).nullable().optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  published: z.boolean().optional(),
  categoryIds: z.array(uuid).max(10).default([])
});

const cleanHtml = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'strong', 'em', 'u', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'a'],
    allowedAttributes: { a: ['href', 'target', 'rel'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }) }
  });

async function enrichedPosts(rows: (typeof posts.$inferSelect)[], userId?: string) {
  if (!rows.length) return [];
  const ids = rows.map(row => row.id);
  const [likeRows, categoryRows, myLikes, authors] = await Promise.all([
    db.select({ postId: postLikes.postId, value: count() }).from(postLikes).where(inArray(postLikes.postId, ids)).groupBy(postLikes.postId),
    db
      .select({ postId: postCategories.postId, categoryId: categories.id, name: categories.name, slug: categories.slug })
      .from(postCategories)
      .innerJoin(categories, eq(postCategories.categoryId, categories.id))
      .where(inArray(postCategories.postId, ids)),
    userId
      ? db
          .select({ postId: postLikes.postId })
          .from(postLikes)
          .where(and(inArray(postLikes.postId, ids), eq(postLikes.userId, userId)))
      : Promise.resolve([]),
    db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, rows.map(x => x.authorId).filter((x): x is string => !!x)))
  ]);
  const liked = new Set(myLikes.map(x => x.postId));
  return rows.map(row => ({
    ...row,
    likeCount: likeRows.find(x => x.postId === row.id)?.value ?? 0,
    liked: liked.has(row.id),
    categories: categoryRows.filter(x => x.postId === row.id).map(({ categoryId, name, slug }) => ({ id: categoryId, name, slug })),
    authorName: authors.find(x => x.id === row.authorId)?.name ?? 'English Informatics'
  }));
}

export async function contentRoutes(app: FastifyInstance) {
  app.get('/api/categories', async () => {
    const rows = await db.select().from(categories).orderBy(categories.name);
    return { ok: true, categories: rows, data: { categories: rows }, meta: { timestamp: new Date().toISOString() } };
  });

  app.post('/api/categories', async request => {
    const actor = await requireUser(request, ['admin']);
    const { name, description } = parse(
      z.object({ name: z.string().min(2).max(60), description: z.string().max(200).optional() }),
      request.body
    );
    const slug = slugify(name);
    if (!slug) throw new ApiError(422, 'Nombre de categoría no válido.');
    const [existing] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
    if (existing) throw new ApiError(409, 'La categoría ya existe.');
    const category = await db.transaction(async tx => {
      const [created] = await tx
        .insert(categories)
        .values({ name, slug, description: description ?? '' })
        .returning();
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'category',
        entityId: created.id,
        after: created,
        request
      });
      return created;
    });
    return { ok: true, category, data: { category }, meta: { timestamp: new Date().toISOString() } };
  });

  const handleListPosts = async (request: FastifyRequest) => {
    const query = parse(
      z.object({
        category: z.string().optional(),
        categoria: z.string().optional(),
        includeDrafts: z.enum(['true', 'false']).optional()
      }),
      request.query
    );
    const user = await currentUser(request);
    const canSeeDrafts = query.includeDrafts === 'true' && user?.role === 'admin';
    let rows = await db
      .select()
      .from(posts)
      .where(canSeeDrafts ? undefined : eq(posts.published, true))
      .orderBy(desc(posts.createdAt));

    const categoryFilter = query.category || query.categoria;
    if (categoryFilter) {
      const ids = await db
        .select({ postId: postCategories.postId })
        .from(postCategories)
        .innerJoin(categories, eq(postCategories.categoryId, categories.id))
        .where(eq(categories.slug, categoryFilter));
      const allowed = new Set(ids.map(x => x.postId));
      rows = rows.filter(x => allowed.has(x.id));
    }
    const list = await enrichedPosts(rows, user?.id);
    return { ok: true, posts: list, data: { posts: list }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/posts', handleListPosts);
  app.get('/api/v1/public/publicaciones', handleListPosts);
  app.get('/api/v1/admin/publicaciones', async request => {
    await requireUser(request, ['admin']);
    const rows = await db.select().from(posts).orderBy(desc(posts.createdAt));
    const list = await enrichedPosts(rows);
    return { ok: true, posts: list, data: { posts: list }, meta: { timestamp: new Date().toISOString() } };
  });

  const handleGetSinglePost = async (request: FastifyRequest) => {
    const params = request.params as { slug?: string; id?: string };
    const identifier = params.slug ?? params.id ?? '';
    const user = await currentUser(request);
    const isUuid = z.uuid().safeParse(identifier).success;
    const [row] = await db
      .select()
      .from(posts)
      .where(isUuid ? or(eq(posts.id, identifier), eq(posts.slug, identifier)) : eq(posts.slug, identifier))
      .limit(1);
    if (!row || (!row.published && user?.role !== 'admin')) {
      throw new ApiError(404, 'Publicación no encontrada.');
    }

    let currentRow = row;
    if (row.published) {
      const [updated] = await db
        .update(posts)
        .set({ viewCount: sql`${posts.viewCount} + 1` })
        .where(eq(posts.id, row.id))
        .returning();
      if (updated) currentRow = updated;
    }

    const [post] = await enrichedPosts([currentRow], user?.id);
    return { ok: true, post, data: { post }, meta: { timestamp: new Date().toISOString() } };
  };
  app.get('/api/posts/:slug', handleGetSinglePost);
  app.get('/api/v1/public/publicaciones/:id', handleGetSinglePost);

  const handleCreatePost = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin']);
    const input = parse(postInput, request.body);
    const slug = slugify(input.title);
    const bodyHtml = cleanHtml(input.bodyHtml);
    if (!bodyHtml.replace(/<[^>]*>/g, '').trim()) {
      throw new ApiError(422, 'Escribe contenido antes de publicar.');
    }
    const [existing] = await db.select({ id: posts.id }).from(posts).where(eq(posts.slug, slug)).limit(1);
    if (existing) throw new ApiError(409, 'Ya existe una publicación con ese título.');

    const status = input.status ?? (input.published ? 'published' : 'draft');
    const isPublished = status === 'published';

    const [post] = await db.transaction(async tx => {
      const created = await tx
        .insert(posts)
        .values({
          title: input.title,
          slug,
          excerpt: input.excerpt,
          bodyHtml,
          imageUrl: input.imageUrl ?? null,
          status,
          published: isPublished,
          publishedAt: isPublished ? new Date() : null,
          authorId: actor.id
        })
        .returning();
      if (input.categoryIds.length) {
        await tx.insert(postCategories).values(input.categoryIds.map(categoryId => ({ postId: created[0].id, categoryId })));
      }
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'create',
        actionType: 'INSERT',
        entityType: 'post',
        entityId: created[0].id,
        after: { title: input.title, status, published: isPublished },
        request
      });
      return created;
    });
    return { ok: true, post, data: { post }, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/posts', handleCreatePost);
  app.post('/api/v1/admin/publicaciones', handleCreatePost);

  const handleUpdatePost = async (request: FastifyRequest) => {
    const actor = await requireUser(request, ['admin']);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const input = parse(postInput, request.body);
    const [before] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
    if (!before) throw new ApiError(404, 'Publicación no encontrada.');
    const slug = slugify(input.title);
    const bodyHtml = cleanHtml(input.bodyHtml);
    if (!bodyHtml.replace(/<[^>]*>/g, '').trim()) {
      throw new ApiError(422, 'Escribe contenido antes de publicar.');
    }

    const status = input.status ?? (input.published !== undefined ? (input.published ? 'published' : 'draft') : before.status);
    const isPublished = status === 'published';

    const [post] = await db.transaction(async tx => {
      const updated = await tx
        .update(posts)
        .set({
          title: input.title,
          slug,
          excerpt: input.excerpt,
          bodyHtml,
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          status,
          published: isPublished,
          publishedAt: isPublished ? (before.publishedAt ?? new Date()) : before.publishedAt,
          updatedAt: new Date()
        })
        .where(eq(posts.id, id))
        .returning();
      await tx.delete(postCategories).where(eq(postCategories.postId, id));
      if (input.categoryIds.length) {
        await tx.insert(postCategories).values(input.categoryIds.map(categoryId => ({ postId: id, categoryId })));
      }
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'update',
        actionType: 'UPDATE',
        entityType: 'post',
        entityId: id,
        before: { title: before.title, status: before.status, published: before.published },
        after: { title: input.title, status, published: isPublished },
        request
      });
      return updated;
    });
    return { ok: true, post, data: { post }, meta: { timestamp: new Date().toISOString() } };
  };
  app.patch('/api/posts/:id', handleUpdatePost);
  app.patch('/api/v1/admin/publicaciones/:id', handleUpdatePost);

  const handleToggleLike = async (request: FastifyRequest) => {
    const actor = await requireUser(request);
    const { id } = parse(z.object({ id: uuid }), request.params);
    const [post] = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.id, id), eq(posts.published, true))).limit(1);
    if (!post) throw new ApiError(404, 'Publicación no encontrada.');
    const [existing] = await db.select().from(postLikes).where(and(eq(postLikes.postId, id), eq(postLikes.userId, actor.id))).limit(1);
    if (existing) await db.delete(postLikes).where(and(eq(postLikes.postId, id), eq(postLikes.userId, actor.id)));
    else await db.insert(postLikes).values({ postId: id, userId: actor.id }).onConflictDoNothing();
    const [total] = await db.select({ value: count() }).from(postLikes).where(eq(postLikes.postId, id));
    const payload = { liked: !existing, likeCount: total.value };
    return { ok: true, ...payload, data: payload, meta: { timestamp: new Date().toISOString() } };
  };
  app.post('/api/posts/:id/like', handleToggleLike);
  app.post('/api/v1/publicaciones/:id/like', handleToggleLike);

  app.get('/api/admin/content-stats', async request => {
    await requireUser(request, ['admin']);
    const [postCount, likeCount, inquiryCount, allPosts] = await Promise.all([
      db.select({ value: count() }).from(posts),
      db.select({ value: count() }).from(postLikes),
      db.select({ value: count() }).from(inquiries),
      db.select({ viewCount: posts.viewCount }).from(posts)
    ]);
    const views = allPosts.reduce((sum, p) => sum + (p.viewCount ?? 0), 0);
    return {
      ok: true,
      posts: postCount[0].value,
      likes: likeCount[0].value,
      views,
      inquiries: inquiryCount[0].value,
      data: { posts: postCount[0].value, likes: likeCount[0].value, views, inquiries: inquiryCount[0].value },
      meta: { timestamp: new Date().toISOString() }
    };
  });

  app.post('/api/inquiries', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async request => {
    const input = parse(
      z.object({
        name: z.string().min(2).max(120),
        email: z.email().max(254),
        message: z.string().min(10).max(3000),
        kind: z.enum(['contact', 'admissions']).default('contact')
      }),
      request.body
    );
    await db.insert(inquiries).values(input);
    return { ok: true, data: { received: true }, meta: { timestamp: new Date().toISOString() } };
  });

  app.get('/api/inquiries', async request => {
    await requireUser(request, ['admin']);
    const rows = await db.select().from(inquiries).orderBy(desc(inquiries.createdAt)).limit(100);
    return { ok: true, inquiries: rows, data: { inquiries: rows }, meta: { timestamp: new Date().toISOString() } };
  });
}
