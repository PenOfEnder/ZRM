import crypto from 'node:crypto';
import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../db/index.js';
import { administrators, campuses, sessions, students, teachers, users } from '../db/schema.js';
import { ApiError, clientIp, currentUser, extractSessionToken, parse, recordAudit, requireUser } from '../lib/http.js';

const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });
const cookieOptions = () => ({
  path: '/',
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 60 * 60 * 24 * 7
});

async function buildEnrichedUserProfile(userId: string) {
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      firstName: users.firstName,
      lastName: users.lastName,
      secondLastName: users.secondLastName,
      email: users.email,
      phone: users.phone,
      role: users.role,
      active: users.active,
      lastLoginAt: users.lastLoginAt
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return null;

  let specialization: Record<string, unknown> | null = null;
  let campusId: string | null = null;

  if (user.role === 'student') {
    const [st] = await db.select().from(students).where(eq(students.userId, user.id)).limit(1);
    if (st) {
      specialization = st;
      campusId = st.campusId;
    }
  } else if (user.role === 'teacher') {
    const [tc] = await db.select().from(teachers).where(eq(teachers.userId, user.id)).limit(1);
    if (tc) {
      specialization = tc;
      campusId = tc.campusId;
    }
  } else if (user.role === 'admin') {
    const [ad] = await db.select().from(administrators).where(eq(administrators.userId, user.id)).limit(1);
    if (ad) {
      specialization = ad;
      campusId = ad.campusId;
    }
  }

  let campus: { id: string; name: string; city: string } | null = null;
  if (campusId) {
    const [cp] = await db.select({ id: campuses.id, name: campuses.name, city: campuses.city }).from(campuses).where(eq(campuses.id, campusId)).limit(1);
    campus = cp ?? null;
  }

  return {
    ...user,
    campusId,
    campusName: campus?.name ?? null,
    campus,
    specialization
  };
}

export async function authRoutes(app: FastifyInstance) {
  const handleLogin = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parse(loginSchema, request.body);
    const found = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1);
    const user = found[0];
    if (!user || !user.active || !(await argon2.verify(user.passwordHash, input.password))) {
      throw new ApiError(401, 'Correo o contraseña incorrectos.');
    }
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const sourceIp = clientIp(request);
    const now = new Date();

    await db.transaction(async tx => {
      await tx.insert(sessions).values({
        userId: user.id,
        tokenHash,
        sourceIp,
        active: true,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      });
      await tx.update(users).set({ lastLoginAt: now }).where(eq(users.id, user.id));
    });

    reply.setCookie('zrm_session', token, cookieOptions());
    const profile = (await buildEnrichedUserProfile(user.id)) ?? {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };
    return {
      ok: true,
      token,
      user: profile,
      data: { token, user: profile },
      meta: { timestamp: now.toISOString() }
    };
  };

  const handleMe = async (request: FastifyRequest) => {
    const authUser = await currentUser(request);
    const user = authUser ? await buildEnrichedUserProfile(authUser.id) : null;
    return {
      ok: true,
      user,
      data: { user },
      meta: { timestamp: new Date().toISOString() }
    };
  };

  const handleLogout = async (request: FastifyRequest, reply: FastifyReply) => {
    const token = extractSessionToken(request);
    if (token) {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await db.update(sessions).set({ active: false }).where(eq(sessions.tokenHash, tokenHash));
    }
    reply.clearCookie('zrm_session', { path: '/' });
    return { ok: true, data: { loggedOut: true }, meta: { timestamp: new Date().toISOString() } };
  };

  const handleUpdateOwnPhone = async (request: FastifyRequest) => {
    const actor = await requireUser(request);
    const input = parse(z.object({ phone: z.string().trim().max(25).nullable() }), request.body);
    const updated = await db.transaction(async tx => {
      const [before] = await tx.select({ phone: users.phone }).from(users).where(eq(users.id, actor.id)).limit(1);
      const [row] = await tx
        .update(users)
        .set({ phone: input.phone || null, updatedAt: new Date() })
        .where(eq(users.id, actor.id))
        .returning({ id: users.id, phone: users.phone });
      await recordAudit(tx, {
        actorId: actor.id,
        action: 'update_profile_phone',
        actionType: 'UPDATE',
        entityType: 'user',
        entityId: actor.id,
        before,
        after: { phone: row.phone },
        request
      });
      return row;
    });
    const profile = await buildEnrichedUserProfile(updated.id);
    return { ok: true, user: profile, data: { user: profile }, meta: { timestamp: new Date().toISOString() } };
  };

  app.post('/api/auth/login', { config: { rateLimit: { max: 15, timeWindow: '15 minutes' } } }, handleLogin);
  app.post('/api/v1/auth/login', { config: { rateLimit: { max: 15, timeWindow: '15 minutes' } } }, handleLogin);

  app.get('/api/auth/me', handleMe);
  app.get('/api/v1/auth/me', handleMe);

  app.post('/api/auth/logout', handleLogout);
  app.post('/api/v1/auth/logout', handleLogout);

  app.patch('/api/auth/profile', handleUpdateOwnPhone);
  app.patch('/api/v1/auth/profile', handleUpdateOwnPhone);
}
