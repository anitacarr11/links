// Saving. The site lives in a GitHub repository, and saving is a commit to it. The GitHub token is kept on a small
// Cloudflare server (server/worker.js); this browser only holds a device pass that the server gives for the passcode.
export const REPO = 'anitacarr11/links';
export const BRANCH = 'main';
export const SERVER = 'https://links-editor.anitacarr.workers.dev';

const enc = new TextEncoder();
const b64 = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const SLOT = 'links-editor-pass';
export const pass = {
  get() {
    try {
      const p = localStorage.getItem(SLOT);
      return p && Number(p.split('.')[0]) > Date.now() / 1000 + 60 ? p : null;
    } catch { return null; }
  },
  set(p) { try { localStorage.setItem(SLOT, p); } catch { /* private window: works until the tab closes */ } },
  clear() { try { localStorage.removeItem(SLOT); localStorage.removeItem('links-editor-key'); } catch { /* nothing stored */ } },
};

// Thrown when the passcode has to be entered (again).
export class KeyError extends Error {}

async function call(path, method = 'GET', body, auth) {
  let r;
  try {
    r = await fetch(SERVER + path, {
      method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(auth && { Authorization: `Bearer ${auth}` }) },
    });
  } catch { throw new Error('Couldn’t reach the editor server. Check your internet connection and try again.'); }
  const data = await r.json().catch(() => ({}));
  if (r.ok) return data;
  if (r.status === 401) throw new KeyError(data.message || 'Please enter your passcode again.');
  if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub is busy. Wait a few minutes and try again.');
  throw Object.assign(new Error(data.message || `Saving didn’t work (error ${r.status}).`), { status: r.status });
}

export async function login(password) {
  const { pass: p } = await call('/login', 'POST', { password });
  pass.set(p);
  try { localStorage.removeItem('links-editor-key'); } catch { /* nothing stored */ } // GitHub tokens from the old way of logging in
}

function api(path, method, body) {
  const p = pass.get();
  if (!p) throw new KeyError('Please enter your passcode again.');
  return call('/gh' + path, method, body, p);
}

const decode = (f) => JSON.parse(new TextDecoder().decode(unb64(f.content.replace(/\s/g, ''))));
export async function readContent() {
  const f = await api(`/contents/content.json?ref=${BRANCH}`);
  return { content: decode(f), sha: f.sha };
}

// files: { path: string | Uint8Array }. Everything goes in as one commit, so a save is all or nothing.
export async function save(message, files, expectedSha) {
  const head = (await api(`/git/ref/heads/${BRANCH}`)).object.sha;
  if (expectedSha) {
    const now = await api(`/contents/content.json?ref=${head}`);
    if (now.sha !== expectedSha) throw new Error('The page was changed on another device since you opened the editor. Reload to get the latest, then redo your change.');
  }
  const base = (await api(`/git/commits/${head}`)).tree.sha;
  const tree = [];
  const shas = {};
  for (const [path, data] of Object.entries(files)) {
    const { sha } = await api('/git/blobs', 'POST', { encoding: 'base64', content: b64(typeof data === 'string' ? enc.encode(data) : data) });
    shas[path] = sha;
    tree.push({ path, mode: '100644', type: 'blob', sha });
  }
  const t = await api('/git/trees', 'POST', { base_tree: base, tree });
  const c = await api('/git/commits', 'POST', { message, tree: t.sha, parents: [head] });
  await api(`/git/refs/heads/${BRANCH}`, 'PATCH', { sha: c.sha, force: false });
  return shas;
}

// A readable copy of the page, rewritten on every save.
export function toMarkdown(c) {
  const esc = (s) => (s || '').replace(/([\\[\]*_`<>|])/g, '\\$1').replace(/\s*\n\s*/g, ' ');
  const url = (u) => `<${(u || '').replace(/[<>\s]/g, encodeURIComponent)}>`;
  const out = [`# ${esc(c.profile.name)}`, ''];
  if (c.profile.photo) out.push(`![${esc(c.profile.name)}](${c.profile.photo})`, '');
  if (c.profile.bio) out.push(esc(c.profile.bio), '');
  if (c.profile.socials.length) out.push(c.profile.socials.map((s) => `[${s.type[0].toUpperCase()}${s.type.slice(1)}](${url(s.url)})`).join(' · '), '');
  out.push('## Links', '');
  for (const l of c.links) {
    if (l.hidden) continue;
    if (l.type === 'heading') out.push('', `### ${esc(l.title)}`, '');
    else out.push(`- [${esc(l.title)}](${url(l.url)})${l.note ? ` (${esc(l.note)})` : ''}`);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}
