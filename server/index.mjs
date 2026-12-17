import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import {
  activateAccount,
  authenticateRequest,
  bootstrapInitialDirector,
  bootstrapStatus,
  changeUserPassword,
  confirmPasswordRecovery,
  createProvisionedUser,
  ensureSeededAccounts,
  getPortalSetupStatus,
  initializePortalAccount,
  listUsers,
  loginUser,
  logoutSession,
  requestPasswordRecovery,
  sessionTokenHashFromRequest,
  toSafeUser,
} from './auth/authService.mjs';
import {
  AuthorizationError,
  assertOrganizationAccess,
  assertSchoolAccess,
  hasPermission,
  isSensitiveSyncEntity,
  validateAndScopeSyncItems,
} from './auth/authorize.mjs';
import { serializeSessionCookie } from './auth/crypto.mjs';
import {
  assignTeacherToClass,
  getSchoolOverview,
  listSchoolClasses,
  listSchoolStudents,
  updateSchoolUserStatus,
  upsertSchoolClass,
} from './school/schoolService.mjs';
import {
  commitPromotions,
  getStudentWorkspace,
  previewPromotions,
} from './school/progressionService.mjs';
import {
  getLinkedChildDetail,
  getLinkedChildrenSummary,
  linkParentToStudent,
  unlinkParentFromStudent,
} from './parent/parentService.mjs';
import {
  getOrganizationMembers,
  getOrganizationOverview,
  getOrganizationReport,
  provisionOrganizationMember,
} from './organizations/orgService.mjs';
import {
  createOrganization,
  createSchool,
  getTactaAuditLogs,
  getTactaOverview,
  getTactaTeam,
  listOrganizations,
  listPendingDevelopers,
  listSchools,
  provisionDeveloper,
  setupDeveloperPassword,
  updateDeveloper,
} from './tacta/tactaService.mjs';
import {
  correctUserProfile,
  eraseOrAnonymizeUser,
} from './privacy/privacyService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.TACTALAB_DATA_DIR
  ? path.resolve(process.env.TACTALAB_DATA_DIR)
  : path.join(__dirname, 'data');
const DIST_DIR = path.join(__dirname, '..', 'dist');
const DB_FILE = path.join(DATA_DIR, 'tactalab-db.json');
const BACKUP_FILE = path.join(DATA_DIR, 'tactalab-db.json.bak');
const LEGACY_BACKUP_FILE = path.join(DATA_DIR, 'tactalab-db.backup.json');
const OLD_STORE_FILE = path.join(DATA_DIR, 'store.json');
const TTS_CACHE_DIR = path.join(DATA_DIR, 'tts-cache');
const DATABASE_URL = process.env.DATABASE_URL || '';
const PORT = Number(process.env.PORT || 8787);
const SYNC_TOKEN = process.env.TACTALAB_SYNC_TOKEN || '';
// Meta MMS-TTS Kinyarwanda (native Rwandan voice). Hugging Face inference now
// requires an access token; without one synthesis fails cleanly and the client
// falls back to any cached/human audio or the device voice.
const HF_TOKEN = process.env.HF_TOKEN || '';
const HF_TTS_MODEL = process.env.HF_TTS_MODEL || 'facebook/mms-tts-kin';
const TTS_MAX_CHARS = 1200;

const DEFAULT_DB = {
  lessons: {},
  students: {},
  progress: {},
  outbox: [],
  users: {},
  sessions: [],
  authTokens: [],
  media: {},
  languagePacks: {},
  ussdSessions: [],
  auditLogs: [],
  feedback: [],
  schoolClasses: [],
  portalInitialized: {},
  parentChildLinks: [],
  organizations: [],
};

const ENTITY_MAP = {
  lesson: 'lessons',
  student: 'students',
  progress: 'progress',
  outbox: 'outbox',
  user: 'users',
  media: 'media',
  languagePack: 'languagePacks',
  ussdSession: 'ussdSessions',
  audit: 'auditLogs',
  auditLog: 'auditLogs',
  feedback: 'feedback',
};

function randomId(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

let pgPool = null;
async function getPgPool() {
  if (!DATABASE_URL) return null;
  if (pgPool) return pgPool;
  try {
    const { Pool } = await import('pg');
    pgPool = new Pool({
      connectionString: DATABASE_URL,
      ssl: process.env.PG_SSL === 'false' ? false : { rejectUnauthorized: false },
    });
    await pgPool.query(
      'CREATE TABLE IF NOT EXISTS tactalab_state (id int primary key, data jsonb not null, updated_at timestamptz default now())',
    );
    return pgPool;
  } catch (error) {
    console.error('Postgres unavailable, falling back to local disk:', error instanceof Error ? error.message : error);
    pgPool = null;
    return null;
  }
}

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function ensureTtsCacheDir() {
  await fs.mkdir(TTS_CACHE_DIR, { recursive: true });
}

/** Stable key for a paragraph's native voice, as required by the offline cache. */
function kinyarwandaTtsHash(lessonId, paragraphIndex, text) {
  return crypto
    .createHash('sha256')
    .update(`${lessonId}|${paragraphIndex}|${text}`)
    .digest('hex');
}

function sniffAudioMime(buffer) {
  if (Buffer.isBuffer(buffer) && buffer.length >= 4) {
    const magic = buffer.subarray(0, 4).toString('latin1');
    if (magic === 'fLaC') return 'audio/flac';
    if (magic === 'OggS') return 'audio/ogg';
    if (magic === 'RIFF') return 'audio/wav';
    if (magic === 'FORM') return 'audio/wav';
    if (magic === '\u001aE\u00df\u00a3') return 'audio/webm';
    if (buffer.subarray(0, 3).toString('latin1') === 'ID3') return 'audio/mpeg';
    if (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0) return 'audio/mpeg';
  }
  return 'audio/mpeg';
}

function sendAudio(res, buffer, meta = {}) {
  res.writeHead(200, {
    'Content-Type': sniffAudioMime(buffer),
    'Content-Length': buffer.length,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Access-Control-Allow-Origin': '*',
    'X-TTS-Cache': meta.cache || 'hit',
    'X-TTS-Model': HF_TTS_MODEL,
    ...SECURITY_HEADERS,
  });
  res.end(buffer);
}

const inflightTts = new Map();
let hfBlockedUntil = 0;

function requestSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  timer.unref?.();
  return controller.signal;
}

/** Calls Hugging Face inference for Meta's native Kinyarwanda voice model. */
async function synthesizeKinyarwanda(text) {
  if (process.env.TACTALAB_FORCE_OFFLINE === '1') throw new Error('offline-mode');
  if (hfBlockedUntil > Date.now()) throw new Error('hf-unauthorized');
  if (!HF_TOKEN) throw new Error('HF_TOKEN missing on server');
  const endpoints = process.env.HF_TTS_URL
    ? [process.env.HF_TTS_URL]
    : [`https://huggingface.co${encodeURIComponent(HF_TTS_MODEL).replace('%2F', '/')}`];
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'audio/flac, audio/mpeg, audio/wav, audio/ogg, */*',
  };
  if (HF_TOKEN) headers.Authorization = `Bearer ${HF_TOKEN}`;
  let lastError = 'tts-unavailable';
  let lastStatus = 503;
  for (const endpoint of endpoints) {
    // Retry once after a short delay when the model is warming up (503).
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ inputs: text, options: { wait_for_model: true } }),
          signal: requestSignal(45_000),
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          // Missing/invalid token: stop retrying so offline fallback is instant.
          if (response.status === 401 || response.status === 403) {
            hfBlockedUntil = Date.now() + 5 * 60_000;
            throw new Error('hf-unauthorized');
          }
          lastStatus = response.status;
          lastError = `hf-${response.status}`;
          console.warn(`[tts] ${HF_TTS_MODEL} HTTP ${response.status}: ${detail.slice(0, 240)}`);
          if (response.status === 503 && attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            continue;
          }
          break;
        }
        const contentType = String(response.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) {
          lastError = 'hf-model-loading';
          lastStatus = 503;
          const detail = await response.text().catch(() => '');
          console.warn(`[tts] ${HF_TTS_MODEL} returned JSON: ${detail.slice(0, 240)}`);
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            continue;
          }
          break;
        }
        const buffer = Buffer.from(await response.arrayBuffer());
        if (!buffer.length) {
          lastError = 'hf-empty-audio';
          lastStatus = 503;
          continue;
        }
        hfBlockedUntil = 0;
        return buffer;
      } catch (error) {
        if (error instanceof Error && error.message === 'hf-unauthorized') throw error;
        if (error instanceof Error && error.message === 'HF_TOKEN missing on server') throw error;
        lastError = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'hf-timeout' : 'hf-unreachable';
        lastStatus = 503;
        console.warn(`[tts] ${endpoint} failed:`, error instanceof Error ? error.message : error);
        break;
      }
    }
  }
  const err = new Error(lastError);
  err.status = lastStatus;
  throw err;
}

let writeDbQueue = Promise.resolve();
async function writeDb(db) {
  const run = async () => {
    const pool = await getPgPool();
  if (pool) {
    try {
      await pool.query(
        'INSERT INTO tactalab_state (id, data, updated_at) VALUES (1, $1, now()) ON CONFLICT (id) DO UPDATE SET data = $1, updated_at = now()',
        [db],
      );
      return;
    } catch (error) {
      console.error('Postgres write failed, falling back to local disk:', error instanceof Error ? error.message : error);
    }
  }
  await ensureDataDir();
  const json = JSON.stringify(db, null, 2);
  for (const target of [BACKUP_FILE, LEGACY_BACKUP_FILE]) {
    try {
      await fs.copyFile(DB_FILE, target);
    } catch {
      /* no previous database yet */
    }
  }
  const tmp = `${DB_FILE}.tmp`;
  await fs.writeFile(tmp, json, 'utf8');
  try {
    await fs.rename(tmp, DB_FILE);
  } catch {
    await fs.copyFile(tmp, DB_FILE);
    await fs.unlink(tmp).catch(() => undefined);
  }
  };
  const result = writeDbQueue.then(() => run(), () => run());
  writeDbQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readDb() {
  const pool = await getPgPool();
  if (pool) {
    try {
      const result = await pool.query('SELECT data FROM tactalab_state WHERE id = 1');
      if (result.rows.length > 0) {
        const parsed = result.rows[0].data;
        return { ...DEFAULT_DB, ...parsed };
      }
      const fresh = { ...DEFAULT_DB };
      await writeDb(fresh);
      return fresh;
    } catch (error) {
      console.error('Postgres read failed, falling back to local disk:', error instanceof Error ? error.message : error);
    }
  }
  await ensureDataDir();
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_DB, ...parsed };
  } catch {
    for (const candidate of [BACKUP_FILE, LEGACY_BACKUP_FILE]) {
      try {
        const raw = await fs.readFile(candidate, 'utf8');
        const parsed = JSON.parse(raw);
        await writeDb({ ...DEFAULT_DB, ...parsed });
        return { ...DEFAULT_DB, ...parsed };
      } catch {
        /* try next backup candidate */
      }
    }
    try {
      const raw = await fs.readFile(OLD_STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        const migrated = { ...DEFAULT_DB, ...parsed };
        await writeDb(migrated);
        return migrated;
      } catch {
        const fresh = { ...DEFAULT_DB };
        await writeDb(fresh);
        return fresh;
      }
  }
}

async function fileSha256(filePath) {
  const buffer = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-sync-token, x-sync-signature',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    ...SECURITY_HEADERS,
  });
  res.end(JSON.stringify(body));
}

function sendJsonWithHeaders(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, x-sync-token, x-sync-signature',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    ...extraHeaders,
    ...SECURITY_HEADERS,
  });
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 25 * 1024 * 1024) reject(new Error('payload-too-large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('invalid-json'));
      }
    });
    req.on('error', reject);
  });
}

function upsertCollectionItem(collection, payload) {
  if (Array.isArray(collection)) {
    const index = collection.findIndex((item) => item?.id === payload?.id);
    if (index >= 0) collection[index] = payload;
    else collection.push(payload);
  } else if (payload?.id) {
    collection[payload.id] = payload;
  }
}

function deleteCollectionItem(collection, id) {
  if (Array.isArray(collection)) {
    const index = collection.findIndex((item) => item?.id === id);
    if (index >= 0) collection.splice(index, 1);
  } else if (id) {
    delete collection[id];
  }
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https: http:; worker-src 'self' blob:; frame-ancestors 'self'",
};

// Simple in-memory per-IP rate limiter for API endpoints.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 120;
const TTS_RATE_LIMIT_MAX = 900; // Pre-caching a whole school fires many cached reads.
const rateLimitBuckets = new Map();
function rateLimitOk(ip, max = RATE_LIMIT_MAX, scope = 'api') {
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= max) return false;
  bucket.count += 1;
  return true;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function applySecurityHeaders(res, req) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
  const secure =
    Boolean(req && req.socket && req.socket.encrypted) ||
    String((req && req.headers && req.headers['x-forwarded-proto']) || '')
      .toLowerCase()
      .includes('https');
  if (secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

function sendFile(res, filePath) {
  return fs.readFile(filePath).then((buffer) => {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
      ...SECURITY_HEADERS,
    });
    res.end(buffer);
  });
}

function localLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 25 * 1024 * 1024) reject(new Error('payload-too-large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function verifySyncAuth(req, raw) {
  if (!SYNC_TOKEN) return false;
  const signature = req.headers['x-sync-signature'];
  if (signature) {
    const expected = crypto.createHmac('sha256', SYNC_TOKEN).update(raw).digest('hex');
    const provided = String(signature).replace(/^sha256=/, '').trim().toLowerCase();
    if (expected.length !== provided.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'));
    } catch {
      return false;
    }
  }
  return req.headers['x-sync-token'] === SYNC_TOKEN;
}

function appendAuditEntry(db, entry) {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  const item = {
    id: randomId('audit'),
    action: entry.action,
    actorId: entry.actorId ?? null,
    actorName: entry.actorName ?? null,
    role: entry.role ?? null,
    entityType: entry.entityType ?? 'server',
    entityId: entry.entityId ?? null,
    detail: entry.detail ?? null,
    ip: entry.ip ?? null,
    portal: entry.portal ?? null,
    at: Date.now(),
  };
  db.auditLogs.push(item);
  if (db.auditLogs.length > 5000) {
    db.auditLogs.splice(0, db.auditLogs.length - 5000);
  }
  return item;
}

/**
 * Authenticates the request, checks a database permission, and appends a
 * redacted audit entry on every access attempt (allowed or denied).
 * Sends the 401/403 response itself and returns null on denial.
 */
async function guardDatabaseRoute(req, res, { permission, action, clientIp }) {
  const db = await readDb();
  const auth = authenticateRequest(db, req);
  let status = null;
  let code = null;
  if (!auth) {
    status = 401;
    code = 'unauthenticated';
  } else if (!hasPermission(auth.user, permission)) {
    status = 403;
    code = 'forbidden';
  }
  appendAuditEntry(db, {
    action,
    actorId: auth?.user?.id ?? null,
    actorName: auth?.user?.name ?? null,
    role: auth?.user?.role ?? null,
    entityType: 'database',
    entityId: action,
    detail: status ? `Denied: ${code}` : 'Access granted',
    ip: clientIp,
  });
  try {
    await writeDb(db);
  } catch (error) {
    console.error('[audit] could not persist database access audit:', error instanceof Error ? error.message : error);
  }
  if (status) {
    sendJson(res, status, { ok: false, error: code });
    return null;
  }
  return { db, user: auth.user };
}

function hasGatewayToken(req, url) {
  if (!SYNC_TOKEN) return false;
  const headerToken = String(req.headers['x-sync-token'] || '');
  const authorization = String(req.headers.authorization || '');
  const bearer = authorization.toLowerCase().startsWith('bearer ') ? authorization.slice(7).trim() : '';
  const queryToken = String(url.searchParams.get('token') || '');
  return headerToken === SYNC_TOKEN || bearer === SYNC_TOKEN || queryToken === SYNC_TOKEN;
}

function sendAuthzError(res, error) {
  if (error instanceof AuthorizationError) {
    sendJson(res, error.status, { ok: false, error: error.code });
  } else {
    sendJson(res, 403, { ok: false, error: 'forbidden' });
  }
}

function isSecureRequest(req) {
  return Boolean(req.socket?.encrypted) || String(req.headers['x-forwarded-proto'] || '').toLowerCase().includes('https');
}

function isLoopbackIp(ip) {
  const raw = String(ip || '').trim().toLowerCase();
  return raw === '127.0.0.1' || raw === '::1' || raw === '::ffff:127.0.0.1' || raw === 'localhost';
}

function checkAuthCsrf(req) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null;
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return { status: 415, error: 'unsupported-media-type' };
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      const originUrl = new URL(String(origin));
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      if (!host) return { status: 403, error: 'origin-mismatch' };
      const sameHost = originUrl.host === host;
      // The Vite dev proxy changes Host to localhost:8787 while the browser
      // Origin stays on localhost:5173. Loopback-to-loopback is still local.
      let localDevProxy = false;
      if (!sameHost) {
        const hostUrl = new URL(`${originUrl.protocol}//${host}`);
        const originHostname = String(originUrl.hostname).replace(/^\[|\]$/g, '');
        const targetHostname = String(hostUrl.hostname).replace(/^\[|\]$/g, '');
        localDevProxy = isLoopbackIp(originHostname) && isLoopbackIp(targetHostname);
      }
      if (!sameHost && !localDevProxy) {
        return { status: 403, error: 'origin-mismatch' };
      }
    } catch {
      return { status: 403, error: 'origin-mismatch' };
    }
  }
  return null;
}

function sendAuthError(res, result) {
  const payload = { error: result.error || 'auth-error' };
  if (result.message) payload.message = result.message;
  if (result.locked) {
    payload.locked = true;
    payload.retryAfterSeconds = result.retryAfterSeconds;
  }
  sendJsonWithHeaders(res, result.status || 400, payload);
}

async function handleAuthRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method;

  const csrf = checkAuthCsrf(req);
  if (csrf) {
    sendJsonWithHeaders(res, csrf.status, { error: csrf.error });
    return true;
  }

  try {
    if (pathname === '/api/auth/bootstrap-status' && method === 'GET') {
      const db = await readDb();
      sendJsonWithHeaders(res, 200, bootstrapStatus(db));
      return true;
    }

    if (pathname === '/api/auth/bootstrap' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const result = bootstrapInitialDirector(db, body, { ip: clientIp });
      if (result.ok) {
        await writeDb(db);
        sendJsonWithHeaders(res, result.status || 201, { user: result.user });
      } else {
        sendAuthError(res, result);
      }
      return true;
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const result = loginUser(db, {
        identifier: body.identifier ?? body.email ?? body.username,
        password: body.password,
        portal: body.portal,
        schoolCode: body.schoolCode,
        ip: clientIp,
        userAgent: req.headers['user-agent'],
      });
      if (!result.ok) {
        await writeDb(db);
        sendAuthError(res, result);
        return true;
      }
      await writeDb(db);
      const cookie = serializeSessionCookie(result.token, {
        isSecure: isSecureRequest(req),
        maxAgeSeconds: 12 * 60 * 60,
        expires: result.expiresAt,
      });
      sendJsonWithHeaders(
        res,
        200,
        { user: result.user, expiresAt: result.expiresAt },
        { 'Set-Cookie': cookie },
      );
      return true;
    }

    if (pathname === '/api/auth/portal-setup-status' && method === 'GET') {
      const db = await readDb();
      sendJsonWithHeaders(res, 200, getPortalSetupStatus(db));
      return true;
    }

    if (pathname === '/api/auth/portal-setup' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const result = initializePortalAccount(db, body, { ip: clientIp });
      if (result.ok) {
        await writeDb(db);
        sendJsonWithHeaders(res, result.status || 201, { ok: true, user: result.user });
      } else {
        sendAuthError(res, result);
      }
      return true;
    }

    if (pathname === '/api/auth/change-password' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const auth = authenticateRequest(db, req);
      if (!auth) {
        sendJsonWithHeaders(res, 401, { ok: false, error: 'unauthenticated' });
        return true;
      }
      const result = changeUserPassword(
        db,
        auth.user.id,
        { currentPassword: body.currentPassword, newPassword: body.newPassword },
        sessionTokenHashFromRequest(req),
        { ip: clientIp },
      );
      await writeDb(db);
      if (result.ok) {
        sendJsonWithHeaders(res, 200, { ok: true });
      } else {
        sendAuthError(res, result);
      }
      return true;
    }

    if (pathname === '/api/auth/session' && method === 'GET') {
      const db = await readDb();
      const auth = authenticateRequest(db, req);
      if (!auth) {
        sendJsonWithHeaders(res, 401, { authenticated: false });
      } else {
        sendJsonWithHeaders(res, 200, {
          authenticated: true,
          user: auth.user,
          expiresAt: auth.session.expiresAt,
        });
      }
      return true;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const db = await readDb();
      const result = logoutSession(db, req, { ip: clientIp, isSecure: isSecureRequest(req) });
      if (result.revoked) await writeDb(db);
      sendJsonWithHeaders(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': result.clearCookie },
      );
      return true;
    }

    if (pathname === '/api/auth/activate' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const result = activateAccount(db, body.token, body.password ?? body.newPassword, {
        ip: clientIp,
      });
      if (result.ok) {
        await writeDb(db);
        sendJsonWithHeaders(res, result.status || 200, { user: result.user });
      } else {
        sendAuthError(res, result);
      }
      return true;
    }

    if (pathname === '/api/auth/recovery/request' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const local = isLoopbackIp(clientIp);
      const result = requestPasswordRecovery(
        db,
        {
          identifier: body.identifier ?? body.email,
          ip: clientIp,
          isLocalRequest: local,
        },
        { ip: clientIp, isLocalRequest: local, nodeEnv: process.env.NODE_ENV },
      );
      if (result._changed) await writeDb(db);
      const payload = { ok: true, message: result.message };
      if (result.recoveryToken) payload.recoveryToken = result.recoveryToken;
      sendJsonWithHeaders(res, 200, payload);
      return true;
    }

    if (pathname === '/api/auth/recovery/confirm' && method === 'POST') {
      const body = await parseBody(req);
      const db = await readDb();
      const result = confirmPasswordRecovery(db, body.token, body.password ?? body.newPassword, {
        ip: clientIp,
      });
      if (result.ok) {
        await writeDb(db);
        sendJsonWithHeaders(res, result.status || 200, { user: result.user });
      } else {
        sendAuthError(res, result);
      }
      return true;
    }

    if (pathname.startsWith('/api/auth/')) {
      sendJsonWithHeaders(res, 404, { error: 'not-found' });
      return true;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'auth-error';
    if (message === 'invalid-json') {
      sendJsonWithHeaders(res, 400, { error: 'invalid-json' });
    } else if (message === 'payload-too-large') {
      sendJsonWithHeaders(res, 413, { error: 'payload-too-large' });
    } else {
      console.error('[auth] request failed:', message);
      sendJsonWithHeaders(res, 500, { error: 'auth-error' });
    }
    return true;
  }
  return false;
}

async function handleSchoolRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const isSchoolPath =
    pathname === '/api/school/overview' ||
    pathname === '/api/school/students' ||
    pathname === '/api/school/classes' ||
    pathname === '/api/school/assign-teacher' ||
    pathname === '/api/school/user-status' ||
    pathname === '/api/school/promotions/preview' ||
    pathname === '/api/school/promotions/commit' ||
    pathname === '/api/school/link-parent-child' ||
    pathname === '/api/school/unlink-parent-child';
  if (!isSchoolPath) return false;

  const needsCsrf = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  if (needsCsrf) {
    const csrf = checkAuthCsrf(req);
    if (csrf) {
      sendJson(res, csrf.status, { ok: false, error: csrf.error });
      return true;
    }
  }

  const db = await readDb();
  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  const actor = auth.user;

  const sendResult = async (result, audit) => {
    if (!result.ok) {
      sendJson(res, result.status || 400, {
        ok: false,
        error: result.error,
        message: result.message,
      });
      return;
    }
    if (audit) {
      appendAuditEntry(db, {
        action: audit.action,
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: audit.entityType,
        entityId: audit.entityId,
        detail: audit.detail,
        ip: clientIp,
      });
      await writeDb(db);
    }
    sendJson(res, audit?.status || 200, { ...result, ok: true });
  };

  try {
    if (pathname === '/api/school/overview' && method === 'GET') {
      const result = getSchoolOverview(db, actor);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/school/students' && method === 'GET') {
      const result = listSchoolStudents(db, actor, {
        page: url.searchParams.get('page'),
        limit: url.searchParams.get('limit'),
        q: url.searchParams.get('q'),
        gradeLevel: url.searchParams.get('gradeLevel'),
      });
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/school/classes' && method === 'GET') {
      const result = listSchoolClasses(db, actor);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/school/classes' && method === 'POST') {
      const body = await parseBody(req);
      const result = upsertSchoolClass(db, actor, body);
      await sendResult(result, result.ok ? {
        action: 'SCHOOL_CLASS_UPDATED',
        entityType: 'schoolClass',
        entityId: result.class.id,
        detail: `${result.created ? 'Created' : 'Updated'} class ${result.class.name}`,
        status: result.created ? 201 : 200,
      } : null);
      return true;
    }

    if (pathname === '/api/school/assign-teacher' && method === 'POST') {
      const body = await parseBody(req);
      const result = assignTeacherToClass(db, actor, body);
      await sendResult(result, result.ok ? {
        action: 'SCHOOL_TEACHER_ASSIGNED',
        entityType: 'schoolClass',
        entityId: result.class.id,
        detail: `Assigned teacher ${result.teacher.name} to ${result.class.name}`,
        status: 200,
      } : null);
      return true;
    }

    if (pathname === '/api/school/user-status' && method === 'POST') {
      const body = await parseBody(req);
      const result = updateSchoolUserStatus(db, actor, body);
      await sendResult(result, result.ok ? {
        action: 'SCHOOL_USER_STATUS_UPDATED',
        entityType: 'user',
        entityId: result.user.id,
        detail: `Set account status to ${result.user.status}`,
        status: 200,
      } : null);
      return true;
    }

    if (pathname === '/api/school/link-parent-child' && method === 'POST') {
      const body = await parseBody(req);
      const result = linkParentToStudent(db, actor, body);
      await sendResult(result, result.ok ? {
        action: 'PARENT_CHILD_LINKED',
        entityType: 'parentChildLink',
        entityId: result.link.id,
        detail: `Linked parent ${result.link.parentUserId} to student ${result.link.studentId}`,
        status: 200,
      } : null);
      return true;
    }

    if (pathname === '/api/school/unlink-parent-child' && method === 'POST') {
      const body = await parseBody(req);
      const result = unlinkParentFromStudent(db, actor, body);
      await sendResult(result, result.ok ? {
        action: 'PARENT_CHILD_UNLINKED',
        entityType: 'parentChildLink',
        entityId: `${result.parentUserId}:${result.studentId}`,
        detail: `Unlinked parent ${result.parentUserId} from student ${result.studentId}`,
        status: 200,
      } : null);
      return true;
    }

    if (pathname === '/api/school/promotions/preview' && method === 'POST') {
      const body = await parseBody(req);
      const result = previewPromotions(db, actor, body);
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/school/promotions/commit' && method === 'POST') {
      const body = await parseBody(req);
      const result = commitPromotions(db, actor, body);
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      appendAuditEntry(db, {
        action: 'ACADEMIC_PROMOTION_COMMITTED',
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: 'academicPromotion',
        entityId: result.target?.targetAcademicYear ?? null,
        detail: `Promoted ${result.promotedCount} students to ${result.target?.targetAcademicYear ?? 'target year'}`,
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, 200, result);
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'not-found' });
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      sendAuthzError(res, error);
    } else if (error instanceof Error && error.message === 'invalid-json') {
      sendJson(res, 400, { ok: false, error: 'invalid-json' });
    } else if (error instanceof Error && error.message === 'payload-too-large') {
      sendJson(res, 413, { ok: false, error: 'payload-too-large' });
    } else {
      console.error('[school] request failed:', error instanceof Error ? error.message : error);
      sendJson(res, 500, { ok: false, error: 'school-request-failed' });
    }
    return true;
  }
}

async function handleParentRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const isParentPath =
    pathname === '/api/parent/children' || pathname.startsWith('/api/parent/child/');
  if (!isParentPath) return false;
  if (method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'method-not-allowed' });
    return true;
  }

  const db = await readDb();
  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  try {
    if (pathname === '/api/parent/children') {
      const result = getLinkedChildrenSummary(db, auth.user);
      sendJson(res, 200, result);
      return true;
    }
    const rawId = pathname.slice('/api/parent/child/'.length);
    let studentId = rawId;
    try {
      studentId = decodeURIComponent(rawId);
    } catch {
      studentId = rawId;
    }
    const result = getLinkedChildDetail(db, auth.user, studentId);
    if (!result.ok) {
      sendJson(res, result.status || 400, {
        ok: false,
        error: result.error,
        message: result.message,
      });
      return true;
    }
    sendJson(res, 200, result);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      sendAuthzError(res, error);
    } else {
      console.error('[parent] request failed:', error instanceof Error ? error.message : error);
      sendJson(res, 500, { ok: false, error: 'parent-request-failed' });
    }
  }
  void clientIp;
  return true;
}

async function handlePrivacyRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const isPrivacyPath =
    pathname === '/api/privacy/correct-profile' ||
    pathname === '/api/privacy/erase-account';
  if (!isPrivacyPath) return false;

  if (method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'method-not-allowed' });
    return true;
  }

  const csrf = checkAuthCsrf(req);
  if (csrf) {
    sendJson(res, csrf.status, { ok: false, error: csrf.error });
    return true;
  }

  const db = await readDb();
  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  const actor = auth.user;

  try {
    const body = await parseBody(req);
    if (pathname === '/api/privacy/correct-profile') {
      const result = correctUserProfile(db, actor, { ...body, ip: clientIp });
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      await writeDb(db);
      sendJson(res, result.status || 200, { ok: true, user: result.user });
      return true;
    }

    if (pathname === '/api/privacy/erase-account') {
      const result = eraseOrAnonymizeUser(db, actor, { ...body, ip: clientIp });
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      await writeDb(db);
      sendJson(res, result.status || 200, {
        ok: true,
        user: result.user,
        revokedSessions: result.revokedSessions,
      });
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'not-found' });
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      sendAuthzError(res, error);
    } else if (error instanceof Error && error.message === 'invalid-json') {
      sendJson(res, 400, { ok: false, error: 'invalid-json' });
    } else if (error instanceof Error && error.message === 'payload-too-large') {
      sendJson(res, 413, { ok: false, error: 'payload-too-large' });
    } else {
      console.error('[privacy] request failed:', error instanceof Error ? error.message : error);
      sendJson(res, 500, { ok: false, error: 'privacy-request-failed' });
    }
    return true;
  }
}

async function handleClassroomRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  if (pathname !== '/api/classroom/lan-info' || method !== 'GET') return false;

  const db = await readDb();
  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  const actor = auth.user;
  if (actor.role !== 'teacher' && actor.role !== 'director' && actor.role !== 'sneco') {
    sendJson(res, 403, { ok: false, error: 'forbidden' });
    return true;
  }
  const lanUrls = localLanIps().map((ip) => `http://${ip}:${PORT}`);
  sendJson(res, 200, { port: PORT, lanUrls });
  void clientIp;
  return true;
}

async function handleStudentRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  if (pathname !== '/api/student/me' || method !== 'GET') return false;

  const db = await readDb();
  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  try {
    const result = getStudentWorkspace(db, auth.user);
    sendJson(res, 200, result);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      sendAuthzError(res, error);
    } else {
      console.error('[student] request failed:', error instanceof Error ? error.message : error);
      sendJson(res, 500, { ok: false, error: 'student-request-failed' });
    }
  }
  void clientIp;
  return true;
}

async function handleOrganizationRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const isOrgPath =
    pathname === '/api/organizations/overview' ||
    pathname === '/api/organizations/reports' ||
    pathname === '/api/organizations/members' ||
    pathname === '/api/organizations/members/provision';
  if (!isOrgPath) return false;

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = checkAuthCsrf(req);
    if (csrf) {
      sendJson(res, csrf.status, { ok: false, error: csrf.error });
      return true;
    }
  }

  const db = await readDb();
  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  const actor = auth.user;

  const methodNotAllowed = () => {
    sendJson(res, 405, { ok: false, error: 'method-not-allowed' });
    return true;
  };

  try {
    if (pathname === '/api/organizations/overview') {
      if (method !== 'GET') return methodNotAllowed();
      sendJson(res, 200, getOrganizationOverview(db, actor));
      return true;
    }

    if (pathname === '/api/organizations/reports') {
      if (method !== 'GET') return methodNotAllowed();
      const result = getOrganizationReport(db, actor);
      appendAuditEntry(db, {
        action: 'ORG_REPORT_VIEWED',
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: 'organization',
        entityId: result.organization.id,
        detail: `Viewed aggregate inclusion report for organization ${result.organization.id}`,
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/organizations/members') {
      if (method !== 'GET') return methodNotAllowed();
      sendJson(res, 200, getOrganizationMembers(db, actor));
      return true;
    }

    if (pathname === '/api/organizations/members/provision') {
      if (method !== 'POST') return methodNotAllowed();
      const body = await parseBody(req);
      const result = provisionOrganizationMember(db, actor, body, { ip: clientIp });
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      appendAuditEntry(db, {
        action: 'ORG_MEMBER_PROVISIONED',
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: 'user',
        entityId: result.member.id,
        detail: `Provisioned ${result.member.role} ${result.member.id} in organization ${result.organizationId}`,
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, result.status || 201, result);
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'not-found' });
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      sendAuthzError(res, error);
    } else if (error instanceof Error && error.message === 'invalid-json') {
      sendJson(res, 400, { ok: false, error: 'invalid-json' });
    } else if (error instanceof Error && error.message === 'payload-too-large') {
      sendJson(res, 413, { ok: false, error: 'payload-too-large' });
    } else {
      console.error('[organizations] request failed:', error instanceof Error ? error.message : error);
      sendJson(res, 500, { ok: false, error: 'organization-request-failed' });
    }
    return true;
  }
}

async function handleTactaRoute(req, res, url, clientIp) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const isTactaPath =
    pathname === '/api/tacta/overview' ||
    pathname === '/api/tacta/team' ||
    pathname === '/api/tacta/developers/provision' ||
    pathname === '/api/tacta/developers/update' ||
    pathname === '/api/tacta/developers/pending-setup' ||
    pathname === '/api/tacta/developers/pending' ||
    pathname === '/api/tacta/developers/setup-password' ||
    pathname === '/api/tacta/schools' ||
    pathname === '/api/tacta/organizations' ||
    pathname === '/api/tacta/audit-logs';
  if (!isTactaPath) return false;

  const db = await readDb();

  // Pending developer setup list is public (developers have no password yet).
  if ((pathname === '/api/tacta/developers/pending-setup' || pathname === '/api/tacta/developers/pending') && method === 'GET') {
    sendJson(res, 200, { ok: true, developers: listPendingDevelopers(db) });
    return true;
  }

  // Individual developer password setup is public for pending developers.
  if (pathname === '/api/tacta/developers/setup-password' && method === 'POST') {
    const body = await parseBody(req);
    const result = setupDeveloperPassword(db, body, { ip: clientIp });
    if (!result.ok) {
      sendJson(res, result.status || 400, { ok: false, error: result.error, message: result.message });
      return true;
    }
    appendAuditEntry(db, {
      action: 'TACTA_DEVELOPER_PASSWORD_SET',
      actorId: result.developer.id,
      actorName: result.developer.name,
      role: 'developer',
      entityType: 'user',
      entityId: result.developer.id,
      detail: 'Individual developer password set',
      portal: 'tacta',
      ip: clientIp,
    });
    await writeDb(db);
    sendJson(res, 200, result);
    return true;
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = checkAuthCsrf(req);
    if (csrf) {
      sendJson(res, csrf.status, { ok: false, error: csrf.error });
      return true;
    }
  }

  const auth = authenticateRequest(db, req);
  if (!auth) {
    sendJson(res, 401, { ok: false, error: 'unauthenticated' });
    return true;
  }
  const actor = auth.user;

  const methodNotAllowed = () => {
    sendJson(res, 405, { ok: false, error: 'method-not-allowed' });
    return true;
  };

  try {
    if (pathname === '/api/tacta/overview') {
      if (method !== 'GET') return methodNotAllowed();
      sendJson(
        res,
        200,
        getTactaOverview(db, actor, { storageMode: pgPool ? 'postgres' : 'json-file' }),
      );
      return true;
    }

    if (pathname === '/api/tacta/team') {
      if (method !== 'GET') return methodNotAllowed();
      sendJson(res, 200, getTactaTeam(db, actor));
      return true;
    }

    if (pathname === '/api/tacta/developers/provision') {
      if (method !== 'POST') return methodNotAllowed();
      const body = await parseBody(req);
      const result = provisionDeveloper(db, actor, body, { ip: clientIp });
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      appendAuditEntry(db, {
        action: 'TACTA_DEVELOPER_PROVISIONED',
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: 'user',
        entityId: result.developer.id,
        detail: `Provisioned developer ${result.developer.id} with role ${result.developer.developerRole}`,
        portal: 'tacta',
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, result.status || 201, result);
      return true;
    }

    if (pathname === '/api/tacta/developers/update') {
      if (method !== 'POST') return methodNotAllowed();
      const body = await parseBody(req);
      const result = updateDeveloper(db, actor, body, { ip: clientIp });
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return true;
      }
      appendAuditEntry(db, {
        action: 'TACTA_DEVELOPER_UPDATED',
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: 'user',
        entityId: result.developer.id,
        detail: `Updated developer ${result.developer.id}: role=${result.developer.developerRole}, status=${result.developer.status}`,
        portal: 'tacta',
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/tacta/audit-logs') {
      if (method !== 'GET') return methodNotAllowed();
      sendJson(res, 200, getTactaAuditLogs(db, actor));
      return true;
    }

    // Pending developer setup (no auth required to list names)
    if (pathname === '/api/tacta/developers/pending-setup' || pathname === '/api/tacta/developers/pending') {
      if (method !== 'GET') return methodNotAllowed();
      sendJson(res, 200, { ok: true, developers: listPendingDevelopers(db) });
      return true;
    }

    if (pathname === '/api/tacta/developers/setup-password') {
      if (method !== 'POST') return methodNotAllowed();
      const body = await parseBody(req);
      const result = setupDeveloperPassword(db, body, { ip: clientIp });
      if (!result.ok) {
        sendJson(res, result.status || 400, { ok: false, error: result.error, message: result.message });
        return true;
      }
      appendAuditEntry(db, {
        action: 'TACTA_DEVELOPER_PASSWORD_SET',
        actorId: result.developer.id,
        actorName: result.developer.name,
        role: 'developer',
        entityType: 'user',
        entityId: result.developer.id,
        detail: 'Individual developer password set',
        portal: 'tacta',
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, 200, result);
      return true;
    }

    if (pathname === '/api/tacta/schools') {
      if (method === 'GET') {
        const result = listSchools(db, actor);
        if (!result.ok) {
          sendJson(res, result.status || 403, { ok: false, error: result.error, message: result.message });
          return true;
        }
        sendJson(res, 200, result);
        return true;
      }
      if (method === 'POST') {
        const body = await parseBody(req);
        const result = createSchool(db, actor, body, { ip: clientIp });
        if (!result.ok) {
          sendJson(res, result.status || 400, { ok: false, error: result.error, message: result.message });
          return true;
        }
        appendAuditEntry(db, {
          action: 'TACTA_SCHOOL_CREATED',
          actorId: actor.id,
          actorName: actor.name,
          role: actor.role,
          entityType: 'school',
          entityId: result.school.id,
          detail: `Created school ${result.school.name}`,
          portal: 'tacta',
          ip: clientIp,
        });
        await writeDb(db);
        sendJson(res, result.status || 201, result);
        return true;
      }
      return methodNotAllowed();
    }

    if (pathname === '/api/tacta/organizations') {
      if (method === 'GET') {
        const result = listOrganizations(db, actor);
        if (!result.ok) {
          sendJson(res, result.status || 403, { ok: false, error: result.error, message: result.message });
          return true;
        }
        sendJson(res, 200, result);
        return true;
      }
      if (method === 'POST') {
        const body = await parseBody(req);
        const result = createOrganization(db, actor, body, { ip: clientIp });
        if (!result.ok) {
          sendJson(res, result.status || 400, { ok: false, error: result.error, message: result.message });
          return true;
        }
        appendAuditEntry(db, {
          action: 'TACTA_ORG_CREATED',
          actorId: actor.id,
          actorName: actor.name,
          role: actor.role,
          entityType: 'organization',
          entityId: result.organization.id,
          detail: `Created organization ${result.organization.name}`,
          portal: 'tacta',
          ip: clientIp,
        });
        await writeDb(db);
        sendJson(res, result.status || 201, result);
        return true;
      }
      return methodNotAllowed();
    }

    sendJson(res, 404, { ok: false, error: 'not-found' });
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      sendAuthzError(res, error);
    } else if (error instanceof Error && error.message === 'invalid-json') {
      sendJson(res, 400, { ok: false, error: 'invalid-json' });
    } else if (error instanceof Error && error.message === 'payload-too-large') {
      sendJson(res, 413, { ok: false, error: 'payload-too-large' });
    } else {
      console.error('[tacta] request failed:', error instanceof Error ? error.message : error);
      sendJson(res, 500, { ok: false, error: 'tacta-request-failed' });
    }
    return true;
  }
}

let dbWriteLock = Promise.resolve();
function withDbLock(task) {
  const result = dbWriteLock.then(() => task(), () => task());
  dbWriteLock = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res, req);
  const clientIp = String(req.socket?.remoteAddress || 'unknown');
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    const isTts = url.pathname === '/api/tts/kinyarwanda';
    if (!rateLimitOk(clientIp, isTts ? TTS_RATE_LIMIT_MAX : RATE_LIMIT_MAX, isTts ? 'tts' : 'api')) {
      sendJson(res, 429, { error: 'rate-limit-exceeded' });
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (url.pathname.startsWith('/api/auth/')) {
    const handled = await handleAuthRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'tactalab-sync', time: Date.now() });
    return;
  }

  if (url.pathname.startsWith('/api/student/')) {
    const handled = await handleStudentRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname.startsWith('/api/privacy/')) {
    const handled = await handlePrivacyRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname.startsWith('/api/classroom/')) {
    const handled = await handleClassroomRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname.startsWith('/api/parent/')) {
    const handled = await handleParentRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname.startsWith('/api/school/')) {
    const handled = await handleSchoolRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname.startsWith('/api/organizations/')) {
    const handled = await handleOrganizationRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname.startsWith('/api/tacta/')) {
    const handled = await handleTactaRoute(req, res, url, clientIp);
    if (handled) return;
  }

  if (url.pathname === '/api/users/provision' && req.method === 'POST') {
    const csrf = checkAuthCsrf(req);
    if (csrf) {
      sendJson(res, csrf.status, { ok: false, error: csrf.error });
      return;
    }
    const db = await readDb();
    const auth = authenticateRequest(db, req);
    if (!auth) {
      sendJson(res, 401, { ok: false, error: 'unauthenticated' });
      return;
    }
    const actor = auth.user;
    try {
      const body = await parseBody(req);
      const input = {
        name: body.name,
        email: body.email,
        username: body.username,
        avatar: body.avatar,
      };
      const requestedRole = body.role == null ? null : String(body.role);
      if (hasPermission(actor, 'users:provision_school')) {
        if (!actor.schoolId) {
          throw new AuthorizationError(403, 'school-scope-required', 'A school scope is required');
        }
        const role = requestedRole ?? 'student';
        if (!['teacher', 'student', 'parent'].includes(role)) {
          throw new AuthorizationError(403, 'role-not-allowed', 'Role cannot be provisioned by a school administrator');
        }
        if (body.schoolId != null) assertSchoolAccess(actor, body.schoolId);
        if (body.schoolCode != null) {
          const expectedCode = actor.schoolCode ?? actor.schoolId;
          if (
            String(body.schoolCode) !== String(expectedCode) &&
            String(body.schoolCode) !== String(actor.schoolId)
          ) {
            throw new AuthorizationError(403, 'school-access-denied', 'Cannot provision into another school');
          }
        }
        input.role = role;
        input.schoolId = actor.schoolId;
        input.schoolCode = actor.schoolCode ?? actor.schoolId;
      } else if (hasPermission(actor, 'users:provision_org')) {
        if (!actor.organizationId) {
          throw new AuthorizationError(403, 'organization-scope-required', 'An organization scope is required');
        }
        const role = requestedRole ?? 'org_member';
        if (role !== 'org_member') {
          throw new AuthorizationError(403, 'role-not-allowed', 'Organization administrators can only provision org_member accounts');
        }
        if (body.organizationId != null) assertOrganizationAccess(actor, body.organizationId);
        input.role = role;
        input.organizationId = actor.organizationId;
      } else if (hasPermission(actor, 'users:provision_platform')) {
        const role = requestedRole ?? 'developer';
        if (!['developer', 'org_admin', 'sneco'].includes(role)) {
          throw new AuthorizationError(403, 'role-not-allowed', 'Role cannot be provisioned by a platform administrator');
        }
        input.role = role;
        if (body.organizationId != null) input.organizationId = body.organizationId;
        if (body.schoolId != null) input.schoolId = body.schoolId;
        if (body.schoolCode != null) input.schoolCode = body.schoolCode;
      } else {
        throw new AuthorizationError(403, 'forbidden', 'Role cannot provision users');
      }
      if (body.studentId != null) input.studentId = String(body.studentId);
      if (Array.isArray(body.linkedStudentIds)) input.linkedStudentIds = body.linkedStudentIds.map(String);

      const result = createProvisionedUser(db, input, {
        actorId: actor.id,
        actorName: actor.name,
        ip: clientIp,
      });
      if (!result.ok) {
        sendJson(res, result.status || 400, {
          ok: false,
          error: result.error,
          message: result.message,
        });
        return;
      }
      appendAuditEntry(db, {
        action: 'USER_PROVISIONED',
        actorId: actor.id,
        actorName: actor.name,
        role: actor.role,
        entityType: 'user',
        entityId: result.user.id,
        detail: `Provisioned ${result.user.role} account`,
        ip: clientIp,
      });
      await writeDb(db);
      sendJson(res, result.status || 201, {
        ok: true,
        user: result.user,
        activationToken: result.activationToken,
        expiresAt: result.expiresAt,
      });
    } catch (error) {
      if (error instanceof AuthorizationError) {
        sendAuthzError(res, error);
      } else if (error instanceof Error && error.message === 'invalid-json') {
        sendJson(res, 400, { ok: false, error: 'invalid-json' });
      } else if (error instanceof Error && error.message === 'payload-too-large') {
        sendJson(res, 413, { ok: false, error: 'payload-too-large' });
      } else {
        console.error('[users] provisioning failed:', error instanceof Error ? error.message : error);
        sendJson(res, 500, { ok: false, error: 'provision-failed' });
      }
    }
    return;
  }

  if (url.pathname === '/api/users/school' && req.method === 'GET') {
    const db = await readDb();
    const auth = authenticateRequest(db, req);
    if (!auth) {
      sendJson(res, 401, { ok: false, error: 'unauthenticated' });
      return;
    }
    const actor = auth.user;
    if (actor.role !== 'director' && actor.role !== 'sneco') {
      sendJson(res, 403, { ok: false, error: 'forbidden' });
      return;
    }
    if (!actor.schoolId) {
      sendJson(res, 403, { ok: false, error: 'school-scope-required' });
      return;
    }
    const users = listUsers(db)
      .filter((user) => user && user.schoolId != null && String(user.schoolId) === String(actor.schoolId))
      .map((user) => toSafeUser(user));
    sendJson(res, 200, { ok: true, schoolId: actor.schoolId, users });
    return;
  }

  if (url.pathname === '/api/sync' && req.method === 'POST') {
    await withDbLock(async () => {
    let raw = '';
    try {
      raw = await readRawBody(req);
    } catch (error) {
      sendJson(res, 400, { error: error instanceof Error ? error.message : 'bad-request' });
      return;
    }
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      sendJson(res, 400, { error: 'invalid-json' });
      return;
    }
    const db = await readDb();
    const auth = authenticateRequest(db, req);
    // Trusted device sync is allowed only with a valid HMAC/token when
    // TACTALAB_SYNC_TOKEN is configured.
    const trustedDevice = verifySyncAuth(req, raw);
    if (!auth && !trustedDevice) {
      sendJson(res, 401, { error: 'authentication-required' });
      return;
    }
    try {
      const items = Array.isArray(body.items) ? body.items : [];
      let scopedItems;
      if (auth) {
        scopedItems = validateAndScopeSyncItems(auth.user, items, db);
      } else {
        for (const item of items) {
          if (item && typeof item === 'object' && isSensitiveSyncEntity(item.entity)) {
            throw new AuthorizationError(
              403,
              'sync-collection-forbidden',
              'Sync writes to server-only collections are forbidden',
            );
          }
        }
        scopedItems = items;
      }
      for (const item of scopedItems) {
        const entity = item?.entity;
        const op = item?.op;
        const payload = item?.payload;
        if (!entity || !payload) continue;
        const collectionName = ENTITY_MAP[entity] || `${entity}s`;
        if (!db[collectionName]) {
          db[collectionName] = Array.isArray(DEFAULT_DB[collectionName]) ? [] : {};
        }
        const collection = db[collectionName];
        if (op === 'delete') {
          deleteCollectionItem(collection, payload.id);
        } else {
          upsertCollectionItem(collection, payload);
        }
      }
      db.outbox = [];
      await writeDb(db);
      sendJson(res, 200, { ok: true, serverTime: Date.now(), accepted: scopedItems.length });
    } catch (error) {
      if (error instanceof AuthorizationError) {
        sendAuthzError(res, error);
      } else {
        sendJson(res, 400, { error: error instanceof Error ? error.message : 'bad-request' });
      }
    }
    return;
    });
    return;
  }

  if (url.pathname === '/api/ussd-sms' && (req.method === 'POST' || req.method === 'GET')) {
    const db = await readDb();
    const auth = authenticateRequest(db, req);
    if (!auth && !hasGatewayToken(req, url)) {
      sendJson(res, 401, { ok: false, error: 'authentication-required' });
      return;
    }
    let body = {};
    if (req.method === 'POST') {
      try {
        body = await parseBody(req);
      } catch {
        body = {};
      }
    }
    const code = String(body.code || url.searchParams.get('code') || '*789#');
    const phone = String(body.phone || url.searchParams.get('phone') || '+250700000000');
    const text = String(body.text || url.searchParams.get('text') || '');
    let response = '';
    if (code === '*789#' || text === '') {
      response = "CON Welcome to TACTALAB\\n1. Get today's lesson summary\\n2. Request audio call\\n3. Check progress\\n4. Help";
    } else if (text === '1') {
      response = 'END TACTALAB lesson: Water cycle. Key idea: evaporation, condensation, precipitation. Reply CALL to hear it.';
    } else if (text === '2') {
      response = `END An audio call will be placed to ${phone} within 5 minutes.`;
    } else if (text === '3') {
      response = 'END Progress: 3 of 5 lessons completed this week. Keep going!';
    } else {
      response = 'END Thank you. Dial *789# to try again.';
    }

    try {
      db.ussdSessions = Array.isArray(db.ussdSessions) ? db.ussdSessions : [];
      db.ussdSessions.push({
        id: randomId('ussd'),
        phone,
        code,
        text,
        response,
        at: Date.now(),
      });
      if (db.ussdSessions.length > 1000) db.ussdSessions = db.ussdSessions.slice(-1000);
      await writeDb(db);
    } catch {
      /* keep USSD response available even if persistence fails */
    }

    sendJson(res, 200, { ok: true, code, phone, response, channel: 'ussd' });
    return;
  }

  if (url.pathname === '/api/db/checksum' && req.method === 'GET') {
    const guard = await guardDatabaseRoute(req, res, {
      permission: 'db:export',
      action: 'DB_CHECKSUM_ACCESS',
      clientIp,
    });
    if (!guard) return;
    try {
      const sha256 = await fileSha256(DB_FILE);
      const stat = await fs.stat(DB_FILE);
      sendJson(res, 200, { ok: true, sha256, bytes: stat.size, file: path.basename(DB_FILE) });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : 'checksum-failed' });
    }
    return;
  }

  if (url.pathname === '/api/db/export' && req.method === 'GET') {
    const guard = await guardDatabaseRoute(req, res, {
      permission: 'db:export',
      action: 'DB_EXPORT_ACCESS',
      clientIp,
    });
    if (!guard) return;
    try {
      const buffer = await fs.readFile(DB_FILE);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="tactalab-db.json"',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, x-sync-token',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      });
      res.end(buffer);
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : 'export-failed' });
    }
    return;
  }

  if (url.pathname === '/api/db/verify' && req.method === 'POST') {
    const csrf = checkAuthCsrf(req);
    if (csrf) {
      sendJson(res, csrf.status, { error: csrf.error });
      return;
    }
    const guard = await guardDatabaseRoute(req, res, {
      permission: 'db:export',
      action: 'DB_VERIFY_ACCESS',
      clientIp,
    });
    if (!guard) return;
    try {
      const body = await parseBody(req);
      const current = await fileSha256(DB_FILE);
      const provided = String(body.sha256 || '').trim().toLowerCase();
      sendJson(res, 200, {
        ok: true,
        current,
        provided: provided || null,
        match: provided ? provided === current : null,
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : 'verify-failed' });
    }
    return;
  }

  if (url.pathname === '/api/db/backup' && req.method === 'GET') {
    const guard = await guardDatabaseRoute(req, res, {
      permission: 'db:backup',
      action: 'DB_BACKUP_ACCESS',
      clientIp,
    });
    if (!guard) return;
    let backupPath = BACKUP_FILE;
    try {
      await fs.access(BACKUP_FILE);
    } catch {
      backupPath = LEGACY_BACKUP_FILE;
    }
    try {
      const buffer = await fs.readFile(backupPath);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="tactalab-db.json.bak"',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(buffer);
    } catch {
      sendJson(res, 404, { ok: false, error: 'no-backup' });
    }
    return;
  }

  if (url.pathname === '/api/media/native-voice' && req.method === 'POST') {
    const csrf = checkAuthCsrf(req);
    if (csrf) {
      sendJson(res, csrf.status, { ok: false, error: csrf.error });
      return;
    }
    const db = await readDb();
    const auth = authenticateRequest(db, req);
    if (!auth) {
      sendJson(res, 401, { ok: false, error: 'unauthenticated' });
      return;
    }
    const actor = auth.user;
    if (actor.role !== 'teacher' && actor.role !== 'director' && actor.role !== 'sneco') {
      sendJson(res, 403, { ok: false, error: 'forbidden' });
      return;
    }
    let body = {};
    try {
      body = await parseBody(req);
    } catch (error) {
      if (error instanceof Error && error.message === 'invalid-json') {
        sendJson(res, 400, { ok: false, error: 'invalid-json' });
        return;
      }
      if (error instanceof Error && error.message === 'payload-too-large') {
        sendJson(res, 413, { ok: false, error: 'payload-too-large' });
        return;
      }
      sendJson(res, 400, { ok: false, error: 'bad-request' });
      return;
    }

    const locale = String(body.locale ?? 'rw').toLowerCase();
    const text = String(body.text ?? '').replace(/\s+/g, ' ').trim().slice(0, TTS_MAX_CHARS);
    const lessonId = String(body.lessonId ?? '').slice(0, 160);
    const rawParagraph = Number(body.paragraphIndex ?? 0);
    const paragraphIndex = Number.isFinite(rawParagraph) ? Math.trunc(rawParagraph) : 0;

    let dataUrl = String(body.dataUrl ?? body.audioDataUrl ?? body.audioUrl ?? '').trim();
    if (!dataUrl && body.audio) {
      dataUrl = `data:audio/webm;base64,${String(body.audio)}`;
    }
    if (!dataUrl.startsWith('data:')) {
      sendJson(res, 400, { ok: false, error: 'missing-audio' });
      return;
    }
    const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl);
    if (!match) {
      sendJson(res, 400, { ok: false, error: 'invalid-data-url' });
      return;
    }
    const mime = match[1] || 'audio/webm';
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length) {
      sendJson(res, 400, { ok: false, error: 'empty-audio' });
      return;
    }

    let hash = null;
    if (text) {
      hash = kinyarwandaTtsHash(lessonId, paragraphIndex, text);
      try {
        await ensureTtsCacheDir();
        await fs.writeFile(path.join(TTS_CACHE_DIR, `${hash}.audio`), buffer);
      } catch (error) {
        console.error('[media] could not persist tts cache file:', error instanceof Error ? error.message : error);
      }
    }

    if (!db.media || typeof db.media !== 'object' || Array.isArray(db.media)) db.media = {};
    const clip = {
      id: randomId('media'),
      kind: 'audio',
      lessonId: lessonId || undefined,
      paragraphIndex,
      locale,
      title: String(body.title ?? 'Native Kinyarwanda recording').slice(0, 160),
      mimeType: mime,
      dataUrl,
      createdBy: actor.id,
      createdAt: Date.now(),
      text: text || undefined,
    };
    db.media[clip.id] = clip;
    await writeDb(db);

    sendJson(res, 201, { ok: true, clip, hash });
    return;
  }

  if (url.pathname === '/api/media/native-voice' && req.method === 'GET') {
    try {
      const db = await readDb();
      const locale = String(url.searchParams.get('locale') || 'rw').toLowerCase();
      const collection = db.media && typeof db.media === 'object' && !Array.isArray(db.media) ? Object.values(db.media) : [];
      const clips = collection.filter(
        (clip) =>
          clip &&
          clip.kind === 'audio' &&
          String(clip.locale || '').toLowerCase() === locale &&
          typeof clip.dataUrl === 'string' &&
          clip.dataUrl.startsWith('data:'),
      );
      sendJson(res, 200, { ok: true, locale, clips });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : 'media-read-failed' });
    }
    return;
  }

  if (url.pathname === '/api/tts/kinyarwanda' && (req.method === 'GET' || req.method === 'POST')) {
    let body = {};
    if (req.method === 'POST') {
      try {
        body = await parseBody(req);
      } catch {
        sendJson(res, 400, { ok: false, error: 'invalid-json' });
        return;
      }
    }
    const rawText = String(body.text ?? url.searchParams.get('text') ?? '');
    const text = rawText.replace(/\s+/g, ' ').trim().slice(0, TTS_MAX_CHARS);
    if (!text) {
      sendJson(res, 400, { ok: false, error: 'empty-text' });
      return;
    }
    const lessonId = String(body.lessonId ?? url.searchParams.get('lessonId') ?? '').slice(0, 160);
    const rawParagraph = Number(body.paragraphIndex ?? url.searchParams.get('paragraphIndex') ?? 0);
    const paragraphIndex = Number.isFinite(rawParagraph) ? Math.trunc(rawParagraph) : 0;
    const cacheOnly = body.cacheOnly === true ||
      ['1', 'true', 'yes'].includes(String(body.cacheOnly ?? url.searchParams.get('cacheOnly') ?? '').toLowerCase());
    const hash = kinyarwandaTtsHash(lessonId, paragraphIndex, text);
    const cacheFile = path.join(TTS_CACHE_DIR, `${hash}.audio`);

    // Tier 2 — permanent offline cache: serve from disk with zero internet.
    try {
      const cached = await fs.readFile(cacheFile);
      if (cached.length > 0) {
        if (cacheOnly) {
          sendJson(res, 200, {
            ok: true,
            lang: 'rw',
            hash,
            cached: true,
            bytes: cached.length,
            mime: sniffAudioMime(cached),
            model: HF_TTS_MODEL,
          });
        } else {
          sendAudio(res, cached, { cache: 'hit' });
        }
        return;
      }
    } catch {
      /* not cached yet — synthesize below */
    }

    let job = inflightTts.get(hash);
    if (!job) {
      job = synthesizeKinyarwanda(text).finally(() => inflightTts.delete(hash));
      inflightTts.set(hash, job);
    }
    try {
      const audio = await job;
      try {
        await ensureTtsCacheDir();
        await fs.writeFile(cacheFile, audio);
      } catch (error) {
        console.error('[tts] could not persist cache file:', error instanceof Error ? error.message : error);
      }
      if (cacheOnly) {
        sendJson(res, 200, {
          ok: true,
          lang: 'rw',
          hash,
          cached: false,
          bytes: audio.length,
          mime: sniffAudioMime(audio),
          model: HF_TTS_MODEL,
        });
      } else {
        sendAudio(res, audio, { cache: 'miss' });
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'unknown';
      const status = error instanceof Error && Number.isFinite(error.status) ? error.status : 503;
      console.warn(`[tts] native Kinyarwanda voice unavailable: ${detail}`);
      sendJson(res, status >= 400 ? status : 503, {
        ok: false,
        lang: 'rw',
        error: 'hf-tts-failed',
        status,
        detail,
        cached: false,
        model: HF_TTS_MODEL,
      });
    }
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    const requested = decodeURIComponent(url.pathname || '/');
    const safePath = path.normalize(requested).replace(/^\/+/, '');
    const filePath = path.join(DIST_DIR, safePath || 'index.html');
    if (filePath.startsWith(DIST_DIR)) {
      try {
        const stat = await fs.stat(filePath);
        if (stat.isFile()) {
          applySecurityHeaders(res, req);
          await sendFile(res, filePath);
          return;
        }
      } catch {
        /* fall through to SPA fallback */
      }
      const indexPath = path.join(DIST_DIR, 'index.html');
      try {
        await fs.access(indexPath);
        applySecurityHeaders(res, req);
        await sendFile(res, indexPath);
        return;
      } catch {
        /* dist not built */
      }
    }
  }

  sendJson(res, 404, { error: 'not-found' });
});

try {
  const startupDb = await readDb();
  if (process.env.TACTALAB_SEED_ACCOUNTS !== '0' && ensureSeededAccounts(startupDb)) {
    await writeDb(startupDb);
    console.log('Seeded default TACTALAB accounts.');
  }
} catch (error) {
  console.error('Account seeding failed:', error instanceof Error ? error.message : error);
}

server.listen(PORT, '0.0.0.0', '0.0.0.0', () => {
  console.log(`TACTALAB sync + USSD server listening on http://localhost:${PORT}`);
  for (const ip of localLanIps()) {
    console.log(`  LAN (Wi-Fi): http://${ip}:${PORT}`);
  }
  console.log(`Permanent database: ${DB_FILE}`);
  console.log(`Kinyarwanda voice cache: ${TTS_CACHE_DIR}`);
  console.log(`Native voice model: ${HF_TTS_MODEL}${HF_TOKEN ? ' (authenticated)' : ' (public inference)'}`);
  console.log(`Serving static files from: ${DIST_DIR}`);
});