// Saving. There is no server: the site lives in a GitHub repository, and saving is a commit to it.
// The GitHub key is what protects the page. It is kept only in this browser, never in the repository.
export const REPO = 'anitacarr11/links';
export const BRANCH = 'main';

const enc = new TextEncoder();
const b64 = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const SLOT = 'links-editor-key';
export const key = {
  get() { try { return localStorage.getItem(SLOT); } catch { return null; } },
  set(t) { try { localStorage.setItem(SLOT, t); } catch { /* private window: works until the tab closes */ } },
  clear() { try { localStorage.removeItem(SLOT); } catch { /* nothing stored */ } },
};

// The PIN keeps visitors from wandering into the editor. It can't protect anything by itself, because this code
// is public and four digits can be guessed; nobody can change the page without the GitHub key.
const PIN = { salt: 'Z4sALRU5CiuN6S0rXi7LGg==', hash: 'UhGCAwcgXBoM2eDr2H9fa7FHPORx5z8CqxchThg5c+s=' };
export async function checkPin(pin) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(PIN.salt), iterations: 1_000_000 }, k, 256)) === PIN.hash;
}

export class KeyError extends Error {}
async function api(token, path, method = 'GET', body) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
      method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token && { Authorization: `Bearer ${token}` }) },
    });
  } catch { throw new Error('Couldn’t reach GitHub. Check your internet connection and try again.'); }
  if (r.ok) return r.json();
  if (r.status === 401) throw new KeyError('That GitHub token has expired or isn’t valid.');
  if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub is busy. Wait a few minutes and try again.');
  if (token && (r.status === 403 || (r.status === 404 && method !== 'GET'))) throw new KeyError('That GitHub token isn’t allowed to save to the links repository.');
  throw Object.assign(new Error(`GitHub couldn’t do that (error ${r.status}).`), { status: r.status });
}

const decode = (f) => JSON.parse(new TextDecoder().decode(unb64(f.content.replace(/\s/g, ''))));
// Storing an unused scrap of text proves the key can write, without changing the page.
export const checkKey = (token) => api(token, '/git/blobs', 'POST', { encoding: 'utf-8', content: 'key check' });
export async function readContent(token) {
  const f = await api(token, `/contents/content.json?ref=${BRANCH}`);
  return { content: decode(f), sha: f.sha };
}

// files: { path: string | Uint8Array }. Everything goes in as one commit, so a save is all or nothing.
export async function save(token, message, files, expectedSha) {
  const head = (await api(token, `/git/ref/heads/${BRANCH}`)).object.sha;
  if (expectedSha) {
    const now = await api(token, `/contents/content.json?ref=${head}`);
    if (now.sha !== expectedSha) throw new Error('The page was changed on another device since you opened the editor. Reload to get the latest, then redo your change.');
  }
  const base = (await api(token, `/git/commits/${head}`)).tree.sha;
  const tree = [];
  const shas = {};
  for (const [path, data] of Object.entries(files)) {
    const { sha } = await api(token, '/git/blobs', 'POST', { encoding: 'base64', content: b64(typeof data === 'string' ? enc.encode(data) : data) });
    shas[path] = sha;
    tree.push({ path, mode: '100644', type: 'blob', sha });
  }
  const t = await api(token, '/git/trees', 'POST', { base_tree: base, tree });
  const c = await api(token, '/git/commits', 'POST', { message, tree: t.sha, parents: [head] });
  await api(token, `/git/refs/heads/${BRANCH}`, 'PATCH', { sha: c.sha, force: false });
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
