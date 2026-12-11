// The editor's helper, run free on Cloudflare Workers. It keeps the GitHub token so no browser ever needs it:
// the editor logs in with the PIN, gets a device pass back, and sends its saves through here.
// Secrets (set with `npx wrangler secret put NAME`, never written in this file):
//   PASSWORD      the editor PIN (or password), 4 characters or more
//   GITHUB_TOKEN  a fine-grained token for anitacarr11/links only, Contents: read and write
//   SESSION_KEY   random text used to sign device passes; change it (or the password) to log out every device
// Binding: GUARD, the Guard Durable Object below, which counts wrong PINs one at a time.
//
// Rate limiting: a 4-digit PIN has only 10,000 possibilities, so wrong guesses are made very slow. After 5 wrong PINs
// in a row (from anyone, anywhere) the login waits 15 minutes; every further lockout doubles the wait, up to 7 days.
// That allows a few hundred guesses in the first month and 5 a week after, so guessing all 10,000 would take decades.
// A correct PIN resets it. Devices that are already logged in keep working during a lockout.

const REPO = 'anitacarr11/links';
const BRANCH = 'main';
const ORIGINS = ['https://links.anitacarr.com.au', 'http://localhost:8871'];
const PASS_DAYS = 365;       // how long a device stays logged in
const TRIES = 5;             // wrong PINs in a row before a lockout
const FIRST_WAIT = 15 * 60e3; // first lockout; each one after doubles
const LONGEST_WAIT = 7 * 86400e3;

// The only GitHub calls the editor needs. Anything else is refused, so a device pass can't do more than save the page.
const ALLOWED = [
  ['GET', /^\/contents\/[\w./-]+\?ref=[\w]+$/],
  ['GET', new RegExp(`^/git/ref/heads/${BRANCH}$`)],
  ['GET', /^\/git\/commits\/[0-9a-f]{40,64}$/],
  ['POST', /^\/git\/blobs$/],
  ['POST', /^\/git\/trees$/],
  ['POST', /^\/git\/commits$/],
  ['PATCH', new RegExp(`^/git/refs/heads/${BRANCH}$`)],
];

const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sign(env, text) {
  // The password is part of the key, so changing it logs out every device.
  const k = await crypto.subtle.importKey('raw', enc.encode(`${env.SESSION_KEY}\n${env.PASSWORD}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}

// Compares two strings in the same time whatever they hold, so timing can't reveal the password.
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(String(s)))));
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < p.length; i++) d |= p[i] ^ q[i];
  return d === 0;
}

async function validPass(env, pass) {
  const [exp, sig] = String(pass || '').split('.');
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return same(sig, await sign(env, `pass:${exp}`));
}

const wait = (ms) => {
  const m = Math.ceil(ms / 60e3);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.ceil(m / 60);
  return h < 48 ? `${h} hours` : `${Math.ceil(h / 24)} days`;
};

// Counts wrong PINs. A Durable Object handles one request at a time, so many guesses sent at once can't slip past
// the count the way they could with an ordinary store.
export class Guard {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(req) {
    const { pin } = await req.json();
    return this.state.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const s = (await this.state.storage.get('s')) || { wrong: 0, lockouts: 0, lockedUntil: 0 };
      const nextWait = () => Math.min(FIRST_WAIT * 2 ** s.lockouts, LONGEST_WAIT);
      if (now < s.lockedUntil) return Response.json({ ok: false, lockedUntil: s.lockedUntil });
      if (await same(pin, this.env.PASSWORD)) {
        if (s.wrong || s.lockouts) await this.state.storage.put('s', { wrong: 0, lockouts: 0, lockedUntil: 0 });
        return Response.json({ ok: true });
      }
      s.wrong++;
      if (s.wrong >= TRIES) { s.lockedUntil = now + nextWait(); s.lockouts++; s.wrong = 0; }
      await this.state.storage.put('s', s);
      return Response.json(s.lockedUntil > now ? { ok: false, lockedUntil: s.lockedUntil } : { ok: false, left: TRIES - s.wrong, nextWait: nextWait() });
    });
  }
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const cors = ORIGINS.includes(origin) ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PATCH',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    } : { Vary: 'Origin' };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });

    if (!cors['Access-Control-Allow-Origin']) return reply({ error: 'This only works from the links page.' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!env.PASSWORD || env.PASSWORD.length < 4 || !env.GITHUB_TOKEN || !env.SESSION_KEY) return reply({ error: 'setup', message: 'The editor server isn’t set up yet.' }, 500);

    const url = new URL(req.url);

    if (url.pathname === '/login' && req.method === 'POST') {
      let password = '';
      try { ({ password } = await req.json()); } catch { /* treated as wrong */ }
      const guard = env.GUARD.get(env.GUARD.idFromName('login'));
      const g = await (await guard.fetch('https://guard/check', { method: 'POST', body: JSON.stringify({ pin: String(password ?? '') }) })).json();
      if (g.ok) {
        const exp = Math.floor(Date.now() / 1000) + PASS_DAYS * 86400;
        return reply({ pass: `${exp}.${await sign(env, `pass:${exp}`)}`, expires: exp });
      }
      if (g.lockedUntil) return reply({ error: 'locked', message: `Too many wrong PINs. Try again in ${wait(g.lockedUntil - Date.now())}.` }, 429);
      return reply({ error: 'wrong', message: `Wrong PIN. ${g.left} more ${g.left === 1 ? 'try' : 'tries'}, then it locks for ${wait(g.nextWait)}.` }, 401);
    }

    if (url.pathname.startsWith('/gh/')) {
      const pass = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
      if (!(await validPass(env, pass))) return reply({ error: 'login', message: 'Please enter your PIN again.' }, 401);
      const path = url.pathname.slice(3) + url.search;
      if (!ALLOWED.some(([m, re]) => m === req.method && re.test(path))) return reply({ error: 'not-allowed', message: 'The editor can’t do that.' }, 403);
      const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
        method: req.method,
        body: req.method === 'GET' ? undefined : await req.text(),
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'links-page-editor',
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          ...(req.method !== 'GET' && { 'Content-Type': 'application/json' }),
        },
      });
      if (r.status === 401 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') !== '0') || (r.status === 404 && req.method !== 'GET')) {
        return reply({ error: 'github-token', message: 'The GitHub token on the editor server has expired or lost access. It needs replacing.' }, 502);
      }
      return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });
    }

    return reply({ error: 'not-found' }, 404);
  },
};
