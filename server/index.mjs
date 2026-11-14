import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DIST_DIR = path.join(__dirname, '..', 'dist');
const DB_FILE = path.join(DATA_DIR, 'tactalab-db.json');
const BACKUP_FILE = path.join(DATA_DIR, 'tactalab-db.json.bak');
const LEGACY_BACKUP_FILE = path.join(DATA_DIR, 'tactalab-db.backup.json');
const OLD_STORE_FILE = path.join(DATA_DIR, 'store.json');
const DATABASE_URL = process.env.DATABASE_URL || '';
const PORT = Number(process.env.PORT || 8787);
const SYNC_TOKEN = process.env.TACTALAB_SYNC_TOKEN || '';

const DEFAULT_DB = {
  lessons: {},
  students: {},
  progress: {},
  outbox: [],
  users: {},
  media: {},
  languagePacks: {},
  ussdSessions: [],
  auditLogs: [],
  feedback: [],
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

async function writeDb(db) {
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
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

// Simple in-memory per-IP rate limiter for API endpoints.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 120;
const rateLimitBuckets = new Map();
function rateLimitOk(ip) {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateLimitBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX) return false;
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

function applySecurityHeaders(res) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(key, value);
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
  if (!SYNC_TOKEN) return true;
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

const server = http.createServer(async (req, res) => {
  applySecurityHeaders(res);
  const clientIp = String(req.socket?.remoteAddress || 'unknown');
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    if (!rateLimitOk(clientIp)) {
      sendJson(res, 429, { error: 'rate-limit-exceeded' });
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'tactalab-sync', time: Date.now() });
    return;
  }

  if (url.pathname === '/api/sync' && req.method === 'POST') {
    let raw = '';
    try {
      raw = await readRawBody(req);
    } catch (error) {
      sendJson(res, 400, { error: error instanceof Error ? error.message : 'bad-request' });
      return;
    }
    if (!verifySyncAuth(req, raw)) {
      sendJson(res, 401, { error: 'invalid-sync-signature' });
      return;
    }
    try {
      const body = raw ? JSON.parse(raw) : {};
      const items = Array.isArray(body.items) ? body.items : [];
      const db = await readDb();
      for (const item of items) {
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
      sendJson(res, 200, { ok: true, serverTime: Date.now(), accepted: items.length });
    } catch (error) {
      sendJson(res, 400, { error: error instanceof Error ? error.message : 'bad-request' });
    }
    return;
  }

  if (url.pathname === '/api/ussd-sms' && (req.method === 'POST' || req.method === 'GET')) {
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
      const db = await readDb();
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
    try {
      await readDb();
      const sha256 = await fileSha256(DB_FILE);
      const stat = await fs.stat(DB_FILE);
      sendJson(res, 200, { ok: true, sha256, bytes: stat.size, file: path.basename(DB_FILE) });
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : 'checksum-failed' });
    }
    return;
  }

  if (url.pathname === '/api/db/export' && req.method === 'GET') {
    try {
      await readDb();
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
    try {
      const body = await parseBody(req);
      await readDb();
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

  if (req.method === 'GET' || req.method === 'HEAD') {
    const requested = decodeURIComponent(url.pathname || '/');
    const safePath = path.normalize(requested).replace(/^\/+/, '');
    const filePath = path.join(DIST_DIR, safePath || 'index.html');
    if (filePath.startsWith(DIST_DIR)) {
      try {
        const stat = await fs.stat(filePath);
        if (stat.isFile()) {
          applySecurityHeaders(res);
          await sendFile(res, filePath);
          return;
        }
      } catch {
        /* fall through to SPA fallback */
      }
      const indexPath = path.join(DIST_DIR, 'index.html');
      try {
        await fs.access(indexPath);
        applySecurityHeaders(res);
        await sendFile(res, indexPath);
        return;
      } catch {
        /* dist not built */
      }
    }
  }

  sendJson(res, 404, { error: 'not-found' });
});

server.listen(PORT, () => {
  console.log(`TACTALAB sync + USSD server listening on http://localhost:${PORT}`);
  for (const ip of localLanIps()) {
    console.log(`  LAN (Wi-Fi): http://${ip}:${PORT}`);
  }
  console.log(`Permanent database: ${DB_FILE}`);
  console.log(`Serving static files from: ${DIST_DIR}`);
});