import express from 'express';
import QRCode from 'qrcode';
import pino from 'pino';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} from 'baileys';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, 'auth_session');
const PORT = process.env.PORT || 3000;
const BATCH_SIZE = 25;          // numbers checked per request
const BATCH_DELAY_MS = 1500;    // pause between batches (safer for your account)

const logger = pino({ level: 'silent' });

// ---------------- WhatsApp connection ----------------
let retryDelay = 2000;
const wa = { sock: null, status: 'disconnected', qr: null, me: null, error: null, starting: false };

async function startWhatsApp() {
  if (wa.starting) return;
  wa.starting = true;
  wa.status = 'connecting';
  wa.error = null;
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try { ({ version } = await fetchLatestBaileysVersion()); } catch { /* use library default */ }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger,
      browser: Browsers.windows('Chrome'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    wa.sock = sock;

    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (u) => {
      if (u.qr) {
        wa.qr = await QRCode.toDataURL(u.qr, { width: 300, margin: 1 });
        wa.status = 'qr';
        console.log('QR ready - open the page in your browser and scan it.');
      }
      if (u.connection === 'open') {
        wa.status = 'connected';
        retryDelay = 2000;
        wa.qr = null;
        wa.me = sock.user?.id?.split(':')[0]?.split('@')[0] || null;
        console.log('WhatsApp connected:', wa.me);
      }
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode;
        wa.sock = null;
        wa.me = null;
        wa.starting = false;
        if (code === DisconnectReason.loggedOut) {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          wa.status = 'disconnected';
          wa.error = 'Logged out from phone. Click Connect to scan again.';
          console.log('Logged out.');
        } else {
          wa.status = 'connecting';
          if (code === 408 && !wa.qr) wa.error = 'WhatsApp server tak connection nahi ho raha. Internet check karein.';
          console.log('Connection closed (code', code, ') - reconnecting in', retryDelay / 1000, 's...');
          setTimeout(startWhatsApp, retryDelay);
          retryDelay = Math.min(retryDelay * 2, 30000);
        }
      }
    });
  } catch (e) {
    wa.status = 'disconnected';
    wa.error = e.message;
  } finally {
    wa.starting = false;
  }
}

async function logoutWhatsApp() {
  try { await wa.sock?.logout(); } catch { /* ignore */ }
  try { wa.sock?.end(undefined); } catch { /* ignore */ }
  wa.sock = null;
  fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  Object.assign(wa, { status: 'disconnected', qr: null, me: null, error: null });
}

// ---------------- Number helpers ----------------
export function normalize(raw) {
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/[^\d+]/g, '');
  if (s.startsWith('00')) s = s.slice(2);
  s = s.replace(/\+/g, '');
  if (s.length < 7 || s.length > 15) return null;
  return s;
}

export function prepareNumbers(text, codes) {
  const codeList = (codes || [])
    .map((c) => String(c).replace(/\D/g, ''))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const lines = String(text || '').split(/[\n,;\t]+/);
  const seen = new Set();
  const valid = [];
  const invalid = [];
  const otherCountry = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const n = normalize(line);
    if (!n) { invalid.push(line.trim()); continue; }
    if (seen.has(n)) continue;
    seen.add(n);
    if (codeList.length && !codeList.some((c) => n.startsWith(c))) { otherCountry.push(n); continue; }
    valid.push(n);
  }
  return { valid, invalid, otherCountry };
}

// ---------------- Check job ----------------
let job = null;

async function runJob(numbers) {
  job = { running: true, total: numbers.length, done: 0, onWhatsApp: [], notOnWhatsApp: [], error: null, stop: false };
  try {
    for (let i = 0; i < numbers.length; i += BATCH_SIZE) {
      if (job.stop) break;
      if (!wa.sock || wa.status !== 'connected') throw new Error('WhatsApp disconnected during check');
      const batch = numbers.slice(i, i + BATCH_SIZE);
      const res = (await wa.sock.onWhatsApp(...batch)) || [];
      const found = new Set(res.filter((r) => r.exists).map((r) => String(r.jid).split('@')[0].split(':')[0]));
      for (const n of batch) (found.has(n) ? job.onWhatsApp : job.notOnWhatsApp).push(n);
      job.done += batch.length;
      if (i + BATCH_SIZE < numbers.length) await new Promise((r) => setTimeout(r, BATCH_DELAY_MS));
    }
  } catch (e) {
    job.error = e.message;
  }
  job.running = false;
}

// ---------------- Web server ----------------
const app = express();

// Optional password (set APP_PASSWORD). Required when the app is opened through a public link.
const APP_PASSWORD = process.env.APP_PASSWORD || '';
if (APP_PASSWORD) {
  app.use((req, res, next) => {
    const h = req.headers.authorization || '';
    const pass = h.startsWith('Basic ') ? Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':') : '';
    if (pass === APP_PASSWORD) return next();
    res.set('WWW-Authenticate', 'Basic realm="WhatsApp Filter"').status(401).send('Password required');
  });
}

app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/status', (req, res) => res.json({ status: wa.status, qr: wa.qr, me: wa.me, error: wa.error }));
app.post('/api/connect', async (req, res) => { if (!wa.sock) startWhatsApp(); res.json({ ok: true }); });
app.post('/api/logout', async (req, res) => { await logoutWhatsApp(); res.json({ ok: true }); });

app.post('/api/preview', (req, res) => {
  const { text, codes } = req.body || {};
  res.json(prepareNumbers(text, codes));
});

app.post('/api/check', (req, res) => {
  if (wa.status !== 'connected') return res.status(400).json({ error: 'Pehle WhatsApp connect karein (QR scan).' });
  if (job?.running) return res.status(400).json({ error: 'Ek check pehle se chal raha hai.' });
  const { text, codes } = req.body || {};
  const prep = prepareNumbers(text, codes);
  if (!prep.valid.length) return res.status(400).json({ error: 'Koi valid number nahi mila.' });
  runJob(prep.valid);
  res.json({ ok: true, ...prep, total: prep.valid.length });
});

app.get('/api/job', (req, res) => res.json(job || { running: false }));
app.post('/api/stop', (req, res) => { if (job) job.stop = true; res.json({ ok: true }); });

if (process.env.NO_LISTEN !== '1') {
  app.listen(PORT, () => {
    console.log(`\n  WhatsApp Filter running:  http://localhost:${PORT}\n`);
    if (fs.existsSync(path.join(AUTH_DIR, 'creds.json'))) startWhatsApp(); // auto-reconnect saved session
  });
}
