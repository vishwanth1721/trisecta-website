const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

const CONTENT_PATH = path.join(__dirname, 'content.json');
const MESSAGES_PATH = path.join(__dirname, 'messages.json');
const PUBLIC_DIR = __dirname;

const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_SALT = process.env.ADMIN_SALT || 'trisecta-static-salt-change-in-production';
const ADMIN_HASH = process.env.ADMIN_PASS_HASH || hashPassword('TriSecta@2026');
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

const sessions = new Map();
const contactRateLimit = new Map();

function hashPassword(password) {
  return crypto.pbkdf2Sync(password, ADMIN_SALT, 120000, 32, 'sha256').toString('hex');
}

function safeEqual(a, b) {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (_error) {
    return fallback;
  }
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
}

function sendJson(res, code, body) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(body));
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon'
  };

  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  const headers = {
    'Content-Type': types[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff'
  };

  if (ext === '.css' || ext === '.js' || ext === '.svg') {
    headers['Cache-Control'] = 'public, max-age=86400';
  }

  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;

  cookieHeader.split(';').forEach((chunk) => {
    const [key, ...value] = chunk.trim().split('=');
    cookies[key] = decodeURIComponent(value.join('='));
  });

  return cookies;
}

function createSession(username) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(token, { username, expiresAt });
  return token;
}

function cleanupSessions() {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (session.expiresAt < now) sessions.delete(token);
  }
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded && typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function isAdmin(req) {
  cleanupSessions();
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies.trisecta_session;
  if (!token) return false;
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        const data = body ? JSON.parse(body) : {};
        resolve(data);
      } catch (_error) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function isValidContent(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const required = ['company', 'about', 'services', 'projects', 'process', 'contact', 'seo'];
  return required.every((key) => key in payload);
}

function normalizeText(value, max = 2000) {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, max);
}

function sanitizeContent(payload) {
  const next = JSON.parse(JSON.stringify(payload));
  next.company.name = normalizeText(next.company.name, 80);
  next.company.tagline = normalizeText(next.company.tagline, 180);
  next.company.heroSubtitle = normalizeText(next.company.heroSubtitle, 280);
  next.company.intro = normalizeText(next.company.intro, 400);

  next.company.whyChoose = (next.company.whyChoose || []).slice(0, 6).map((x) => normalizeText(x, 120));

  next.about.story = normalizeText(next.about.story, 500);
  next.about.mission = normalizeText(next.about.mission, 250);
  next.about.vision = normalizeText(next.about.vision, 250);
  next.about.values = (next.about.values || []).slice(0, 8).map((x) => normalizeText(x, 120));

  next.services = (next.services || []).slice(0, 8).map((service) => ({
    id: normalizeText(service.id, 24).toLowerCase().replace(/[^a-z0-9_-]/g, ''),
    title: normalizeText(service.title, 120),
    summary: normalizeText(service.summary, 160),
    details: normalizeText(service.details, 500)
  }));

  next.projects = (next.projects || []).slice(0, 12).map((project) => ({
    name: normalizeText(project.name, 120),
    category: normalizeText(project.category, 60),
    summary: normalizeText(project.summary, 300),
    result: normalizeText(project.result, 180)
  }));

  next.process = (next.process || []).slice(0, 8).map((step) => ({
    step: normalizeText(step.step, 60),
    description: normalizeText(step.description, 250)
  }));

  next.contact.phone = normalizeText(next.contact.phone, 20).replace(/[^0-9+]/g, '');
  next.contact.email = normalizeText(next.contact.email, 120);
  next.contact.whatsapp = normalizeText(next.contact.whatsapp, 20).replace(/[^0-9]/g, '');
  next.contact.instagram = normalizeText(next.contact.instagram, 240);

  next.seo.defaultTitle = normalizeText(next.seo.defaultTitle, 80);
  next.seo.defaultDescription = normalizeText(next.seo.defaultDescription, 200);

  return next;
}

function setSecurityHeaders(res) {
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none';");
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/content') {
    const content = readJson(CONTENT_PATH, {});
    sendJson(res, 200, content);
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/admin/login') {
    parseBody(req)
      .then((body) => {
        const username = normalizeText(body.username, 60);
        const password = typeof body.password === 'string' ? body.password : '';
        const valid = safeEqual(username, ADMIN_USER) && safeEqual(hashPassword(password), ADMIN_HASH);

        if (!valid) {
          sendJson(res, 401, { error: 'Invalid credentials' });
          return;
        }

        const token = createSession(username);
        const secure = (req.headers['x-forwarded-proto'] || '').includes('https');
        res.setHeader('Set-Cookie', `trisecta_session=${token}; HttpOnly; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; SameSite=Strict${secure ? '; Secure' : ''}`);
        sendJson(res, 200, { ok: true });
      })
      .catch(() => sendJson(res, 400, { error: 'Invalid request' }));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/admin/logout') {
    const cookies = parseCookies(req.headers.cookie || '');
    if (cookies.trisecta_session) sessions.delete(cookies.trisecta_session);
    res.setHeader('Set-Cookie', 'trisecta_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict');
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/admin/session') {
    sendJson(res, 200, { authenticated: isAdmin(req) });
    return true;
  }

  if (req.method === 'PUT' && pathname === '/api/admin/content') {
    if (!isAdmin(req)) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return true;
    }

    parseBody(req)
      .then((body) => {
        if (!isValidContent(body)) {
          sendJson(res, 400, { error: 'Invalid content structure' });
          return;
        }

        const sanitized = sanitizeContent(body);
        writeJson(CONTENT_PATH, sanitized);
        sendJson(res, 200, { ok: true });
      })
      .catch(() => sendJson(res, 400, { error: 'Invalid request body' }));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/contact') {
    parseBody(req)
      .then((body) => {
        const ip = getClientIp(req);
        const now = Date.now();
        const hits = (contactRateLimit.get(ip) || []).filter((t) => now - t < 60000);
        if (hits.length >= 5) {
          sendJson(res, 429, { error: 'Too many submissions. Please wait.' });
          return;
        }

        const honey = normalizeText(body.website, 100);
        if (honey) {
          sendJson(res, 200, { ok: true });
          return;
        }

        const formStartedAt = Number(body.formStartedAt || 0);
        if (!Number.isFinite(formStartedAt) || formStartedAt <= 0 || now - formStartedAt < 4000 || now - formStartedAt > 1000 * 60 * 120) {
          sendJson(res, 400, { error: 'Spam check failed' });
          return;
        }

        const name = normalizeText(body.name, 80);
        const email = normalizeText(body.email, 120);
        const message = normalizeText(body.message, 1500);

        if (!name || !email || !message || !email.includes('@')) {
          sendJson(res, 400, { error: 'Please fill all required fields correctly.' });
          return;
        }

        hits.push(now);
        contactRateLimit.set(ip, hits);

        const record = {
          name,
          email,
          message,
          ip,
          submittedAt: new Date().toISOString()
        };

        const messages = readJson(MESSAGES_PATH, []);
        messages.unshift(record);
        writeJson(MESSAGES_PATH, messages.slice(0, 500));

        sendJson(res, 200, { ok: true });
      })
      .catch(() => sendJson(res, 400, { error: 'Invalid request body' }));
    return true;
  }

  return false;
}

const server = http.createServer((req, res) => {
  setSecurityHeaders(res);
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (pathname.startsWith('/api/')) {
    if (!handleApi(req, res, pathname)) {
      sendJson(res, 404, { error: 'API route not found' });
    }
    return;
  }

  const routes = {
    '/': 'index.html',
    '/about': 'about.html',
    '/services': 'services.html',
    '/portfolio': 'portfolio.html',
    '/process': 'process.html',
    '/contact': 'contact.html',
    '/admin': 'admin.html'
  };

  const routeFile = routes[pathname];
  if (routeFile) {
    sendFile(res, path.join(PUBLIC_DIR, routeFile));
    return;
  }

  const safePath = path
    .normalize(pathname)
    .replace(/^([.][.][/\\])+/, '')
    .replace(/^[/\\]+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (filePath.startsWith(PUBLIC_DIR)) {
    sendFile(res, filePath);
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`TriSecta server running on http://${HOST}:${PORT}`);
});
