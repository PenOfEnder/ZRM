import 'dotenv/config';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { authRoutes } from './routes/auth.js';
import { academicRoutes } from './routes/academic.js';
import { academicWorkflowRoutes } from './routes/academic-workflows.js';
import { academicFileRoutes } from './routes/academic-files.js';
import { contentRoutes } from './routes/content.js';
import { ApiError } from './lib/http.js';

const app = Fastify({ logger: true, bodyLimit: 1024 * 1024 });
const webOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',').map(value => value.trim());
await app.register(cookie);
await app.register(cors, { origin: webOrigins, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] });
await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"] } } });
await app.register(rateLimit, { max: 250, timeWindow: '1 minute' });

app.addHook('onRequest', async request => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
    const origin = request.headers.origin;
    if (origin && !webOrigins.includes(origin)) throw new ApiError(403, 'Origen no permitido.');
  }
});

app.setErrorHandler((error, request, reply) => {
  if (error instanceof ApiError) {
    return reply.code(error.status).send({
      ok: false,
      error: error.message,
      errorDetail: {
        code: error.code,
        message: error.message,
        details: error.details
      }
    });
  }
  request.log.error(error);
  return reply.code(500).send({
    ok: false,
    error: 'Ocurrió un error interno. Inténtalo de nuevo.',
    errorDetail: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocurrió un error interno. Inténtalo de nuevo.',
      details: []
    }
  });
});

app.get('/api/health', async () => ({ ok: true, status: 'ok', meta: { timestamp: new Date().toISOString() } }));
app.get('/api/v1/health', async () => ({ ok: true, status: 'ok', meta: { timestamp: new Date().toISOString() } }));
await app.register(authRoutes);
await app.register(academicRoutes);
await app.register(academicWorkflowRoutes);
await app.register(academicFileRoutes);
await app.register(contentRoutes);
await app.listen({ host: '0.0.0.0', port: Number(process.env.API_PORT ?? 4000) });
