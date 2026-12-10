import { el, render, safeUrl, ICONS, SOCIALS } from './app.js?v=20261210182509';
import * as store from './store.js?v=20261210182509';

const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const UP = I('<path d="m5 14 7-7 7 7"/>'), DOWN = I('<path d="m5 10 7 7 7-7"/>'), GRIP = I('<path d="M4 9h16M4 15h16"/>');
const LAYOUTS = { button: 'Button with small picture', featured: 'Large picture', grid: 'Half-width tile' };
const MIN_PASSWORD = 14;

// The key and password stay in memory only: refreshing or closing the tab logs you out.
let token = null, draft = null, baseSha = null, dirty = false, saving = false, panel = null, openId = null, message = null;
let newImages = {};  // path -> { bytes, url } for pictures not published yet
const src = (p) => newImages[p]?.url ?? p;
const json = (o) => JSON.stringify(o, null, 2) + '\n';

export async function open() {
  if (panel) return;
  if (!document.querySelector('link[href^="editor.css"]')) document.head.append(el('link', { rel: 'stylesheet', href: 'editor.css?v=20261210182509' }));
  panel = el('aside', { className: 'ed', 'aria-label': 'Editor' });
  document.body.append(panel);
  document.body.classList.add('editing');
  view('Edit links', el('p', {}, 'Loading…'));
  let login;
  try { login = await store.readLogin(); }
  catch (e) { return panel && view('Edit links', el('p', { className: 'ed-err' }, e.message)); }
  if (panel) login ? showLogin(login) : showConnect(true);
}

function close() {
  if (dirty && !confirm('You have changes that aren’t published. Leave without publishing them?')) return;
  token = draft = null; dirty = false;
  panel.remove(); panel = null;
  document.body.classList.remove('editing');
  // A full reload shows visitors' real view and clears the key from memory.
  history.replaceState(null, '', location.pathname);
  location.reload();
}

function view(title, body, bar) {
  panel.replaceChildren(
    el('div', { className: 'ed-top' }, el('b', {}, title), el('button', { className: 'b sq', type: 'button', 'aria-label': 'Close editor', html: ICONS.close, onclick: close })),
    el('div', { className: 'ed-body' }, body), ...(bar ? [bar] : []));
}

// Runs a form's action with the button disabled and any problem shown underneath.
function form(submitLabel, fields, action) {
  const err = el('p', { className: 'ed-err', role: 'alert', hidden: true });
  const btn = el('button', { className: 'b main' }, submitLabel);
  return el('form', { onsubmit: async (e) => {
    e.preventDefault();
    err.hidden = true; btn.disabled = true; btn.textContent = 'One moment…';
    try { await action(); }
    catch (x) { err.textContent = x.message; err.hidden = false; }
    btn.disabled = false; btn.textContent = submitLabel;
  } }, fields, err, btn);
}

/* ---------- Login ---------- */

function showLogin(login) {
  const pw = el('input', { type: 'password', autocomplete: 'current-password', required: true });
  const user = el('input', { type: 'text', autocomplete: 'username', value: 'links-editor', hidden: true });
  view('Edit links', [
    form('Log in', [user, el('label', {}, 'Password', pw)], async () => {
      const t = await store.unlock(login, pw.value);
      try { await start(t); }
      catch (e) { if (e instanceof store.KeyError) return showConnect(false, e.message); throw e; }
    }),
    el('div', {}, el('button', { className: 'b', type: 'button', onclick: () => showConnect(false) }, 'Forgot password')),
  ]);
  pw.focus();
}

function newPassword() {
  const a = el('input', { type: 'password', autocomplete: 'new-password', required: true, minLength: MIN_PASSWORD });
  const b = el('input', { type: 'password', autocomplete: 'new-password', required: true });
  const shown = el('div', { className: 'pw', hidden: true });
  const suggest = el('button', { className: 'b', type: 'button', onclick: () => {
    // 20 characters from a 32-letter alphabet = 100 bits; no lookalikes such as 0/o or 1/l.
    const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
    const s = [...crypto.getRandomValues(new Uint8Array(20))].map((n) => abc[n % 32]).join('').match(/.{5}/g).join('-');
    a.value = b.value = shown.textContent = s; shown.hidden = false;
  } }, 'Suggest a strong password');
  return {
    fields: [el('label', {}, `New password (at least ${MIN_PASSWORD} characters)`, a), el('label', {}, 'Type it again', b), el('div', {}, suggest), shown,
      el('p', {}, 'Use one you don’t use anywhere else, and save it in your password manager. Anyone with it can change this page.')],
    read() {
      if (a.value !== b.value) throw new Error('The two passwords don’t match.');
      if (a.value.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
      if (/anita|carr|haptiq|password|12345/i.test(a.value) || new Set(a.value).size < 8) throw new Error('That password is too easy to guess. Try the suggested one.');
      return a.value;
    },
  };
}

// First-time setup, forgotten password, or an expired key: all need a fresh GitHub key.
function showConnect(first, why) {
  const [owner, name] = store.REPO.split('/');
  const q = new URLSearchParams({ name: 'Links page editor', description: 'Lets the links page save changes', target_name: owner, expires_in: '365', contents: 'write' });
  const key = el('input', { type: 'password', autocomplete: 'off', required: true, placeholder: 'github_pat_…' });
  const pw = newPassword();
  view(first ? 'Set up editing' : 'Reconnect', [
    why && el('p', { className: 'ed-err' }, why),
    el('p', {}, first ? 'You only do this once. After that you log in with your password, on any device.' : 'Make a new GitHub key, then choose a new password.'),
    el('ol', {},
      el('li', {}, el('a', { className: 'b', style: 'display:inline-block', target: '_blank', rel: 'noopener', href: `https://github.com/settings/personal-access-tokens/new?${q}` }, 'Open GitHub’s key page')),
      el('li', {}, 'Under Repository access, pick “Only select repositories” and choose ', el('b', {}, name), '.'),
      el('li', {}, 'Check that Permissions lists Contents as “Read and write”.'),
      el('li', {}, 'Press Generate token, copy it, and paste it below.')),
    form('Save and log in', [el('label', {}, 'GitHub key', key), pw.fields], async () => {
      const t = key.value.trim();
      if (!t.startsWith('github_pat_')) throw new Error('That isn’t the right kind of key. It should start with github_pat_.');
      await store.save(t, 'Set editor login', { 'login.json': json(await store.lock(t, pw.read())) });
      await start(t);
    }),
  ].filter(Boolean));
}

/* ---------- Editing ---------- */

async function start(t) {
  const { content, sha } = await store.readContent(t);
  token = t; draft = content; baseSha = sha; dirty = false; message = null;
  render(draft, src);
  showEditor();
}

function touch() { dirty = true; message = null; render(draft, src); updateBar(); }

let bar;
function updateBar() {
  const [text, cls] = message ?? [dirty ? 'Changes not published yet' : 'Everything is published', ''];
  bar.msg.textContent = text; bar.msg.className = `ed-msg ${cls}`;
  bar.btn.disabled = !dirty || saving;
  bar.btn.textContent = saving ? 'Publishing…' : 'Publish';
}

function field(label, obj, key, { tag = 'input', type = 'text', after, ...more } = {}) {
  const n = el(tag, { ...(tag === 'input' && { type }), value: obj[key] ?? '', ...more, oninput: () => {
    if (n.value || ['title', 'url', 'name', 'bio'].includes(key)) obj[key] = n.value; else delete obj[key];
    touch(); after?.();
  } });
  return el('label', {}, label, n);
}

function select(label, value, options, onpick) {
  const s = el('select', { onchange: () => onpick(s.value) }, Object.entries(options).map(([v, t]) => el('option', { value: v, selected: v === value }, t)));
  return el('label', {}, label, s);
}

// Pictures are shrunk in the browser so the page stays fast, then filed in images/.
async function addPicture(file, name, max) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('That picture couldn’t be opened. Try a JPG or PNG.'); }
  const k = Math.min(1, max / bmp.width, (max * 2) / bmp.height);
  const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85)); // Safari falls back to PNG
  const slug = (name || 'picture').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'picture';
  const path = `images/${slug}-${Date.now().toString(36)}.${blob.type === 'image/webp' ? 'webp' : 'png'}`;
  newImages[path] = { bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
  return path;
}

function picture(obj, key, name, max) {
  const input = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    if (!input.files[0]) return;
    try { obj[key] = await addPicture(input.files[0], name(), max); touch(); showEditor(); }
    catch (e) { message = [e.message, 'bad']; updateBar(); }
  } });
  return el('div', { className: 'row' }, input,
    obj[key] && el('img', { className: 'ed-thumb', src: src(obj[key]), alt: '' }),
    el('button', { className: 'b', type: 'button', onclick: () => input.click() }, obj[key] ? 'Change picture' : 'Add picture'),
    obj[key] && el('button', { className: 'b red', type: 'button', onclick: () => { delete obj[key]; touch(); showEditor(); } }, 'Remove'));
}

function move(from, to) {
  if (to < 0 || to >= draft.links.length || from === to) return;
  draft.links.splice(to, 0, ...draft.links.splice(from, 1));
  touch(); showEditor();
}

let dragFrom = null;
function item(l, i) {
  const isLink = l.type === 'link', open = openId === l.id;
  const name = el('span', {}, l.title || 'Untitled');
  const li = el('li', { className: `ed-item${l.hidden ? ' off' : ''}${isLink ? '' : ' head'}` });
  const grip = el('span', { className: 'grip', html: GRIP, title: 'Drag to move', draggable: true });
  grip.addEventListener('dragstart', (e) => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.title); e.dataTransfer.setDragImage(li, 10, 20); li.classList.add('drag'); });
  grip.addEventListener('dragend', () => { dragFrom = null; li.classList.remove('drag'); });
  li.addEventListener('dragover', (e) => { if (dragFrom !== null) { e.preventDefault(); li.classList.add('over'); } });
  li.addEventListener('dragleave', () => li.classList.remove('over'));
  li.addEventListener('drop', (e) => { e.preventDefault(); li.classList.remove('over'); if (dragFrom !== null) move(dragFrom, dragFrom < i ? i - 1 : i); });
  const rename = () => { name.textContent = l.title || 'Untitled'; };
  li.append(el('div', { className: 'ed-head' }, grip,
    el('button', { className: 'ed-open', type: 'button', 'aria-expanded': String(open), onclick: () => { openId = open ? null : l.id; showEditor(); } },
      l.image && el('img', { className: 'ed-thumb', src: src(l.image), alt: '' }), name),
    el('button', { className: 'b sq', type: 'button', 'aria-label': `Move ${l.title} up`, html: UP, disabled: i === 0, onclick: () => move(i, i - 1) }),
    el('button', { className: 'b sq', type: 'button', 'aria-label': `Move ${l.title} down`, html: DOWN, disabled: i === draft.links.length - 1, onclick: () => move(i, i + 1) })));
  if (open) {
    const shown = el('input', { type: 'checkbox', checked: !l.hidden, onchange: () => { if (shown.checked) delete l.hidden; else l.hidden = true; li.classList.toggle('off', !!l.hidden); touch(); } });
    li.append(el('div', { className: 'ed-fields' },
      field(isLink ? 'Title' : 'Heading', l, 'title', { after: rename }),
      isLink && field('Web address', l, 'url', { type: 'text', inputMode: 'url', placeholder: 'https://' }),
      isLink && field('Small text under the title (optional)', l, 'note'),
      isLink && select('Style', l.layout, LAYOUTS, (v) => { l.layout = v; touch(); }),
      isLink && picture(l, 'image', () => l.title, 1080),
      el('label', { className: 'check' }, shown, 'Show on the page'),
      el('div', {}, el('button', { className: 'b red', type: 'button', onclick: () => {
        if (!confirm(`Delete “${l.title || 'Untitled'}”?`)) return;
        draft.links.splice(draft.links.indexOf(l), 1); touch(); showEditor();
      } }, isLink ? 'Delete link' : 'Delete heading'))));
  }
  return li;
}

function add(type) {
  const l = { id: crypto.randomUUID(), type, title: type === 'link' ? 'New link' : 'New heading', ...(type === 'link' && { url: '', layout: 'button' }) };
  draft.links.unshift(l); openId = l.id; touch(); showEditor();
  const f = panel.querySelector('.ed-fields input'); f.focus(); f.select();
}

function socials() {
  const list = draft.profile.socials;
  const names = Object.fromEntries(Object.entries(SOCIALS).map(([k, v]) => [k, v[0]]));
  return el('section', {}, el('h3', {}, 'Social icons'),
    list.map((s, i) => el('div', { className: 'row', style: 'align-items:end;flex-wrap:nowrap' },
      select('Icon', s.type, names, (v) => { s.type = v; touch(); }),
      el('div', { className: 'grow' }, field(s.type === 'email' ? 'Email address' : 'Web address', s, 'url')),
      el('button', { className: 'b sq', type: 'button', 'aria-label': `Remove ${names[s.type]}`, html: ICONS.close, onclick: () => { list.splice(i, 1); touch(); showEditor(); } }))),
    el('div', {}, el('button', { className: 'b', type: 'button', onclick: () => { list.push({ type: 'instagram', url: '' }); touch(); showEditor(); } }, 'Add icon')));
}

function showEditor() {
  const at = panel.querySelector('.ed-body')?.scrollTop ?? 0;
  const p = draft.profile, peek = el('button', { className: 'b ed-peek', type: 'button', onclick: () => { peek.textContent = panel.classList.toggle('peek') ? 'Edit' : 'Preview'; } }, panel.classList.contains('peek') ? 'Edit' : 'Preview');
  bar = { msg: el('span', { className: 'ed-msg', role: 'status' }), btn: el('button', { className: 'b main', type: 'button', onclick: publish }) };
  view('Edit links', [
    el('section', {}, el('h3', {}, 'Links'),
      el('div', { className: 'row' }, el('button', { className: 'b main', type: 'button', onclick: () => add('link') }, 'Add link'), el('button', { className: 'b', type: 'button', onclick: () => add('heading') }, 'Add heading')),
      el('ul', { className: 'ed-list' }, draft.links.map(item))),
    el('section', {}, el('h3', {}, 'Profile'), picture(p, 'photo', () => 'profile', 1200), field('Name', p, 'name'), field('Bio', p, 'bio', { tag: 'textarea' })),
    socials(),
    el('section', {}, el('h3', {}, 'Colours'), el('div', { className: 'cols' },
      field('Background', draft.theme, 'background', { type: 'color' }), field('Text', draft.theme, 'text', { type: 'color' }), field('Button text', draft.theme, 'buttonText', { type: 'color' }))),
    el('section', {}, el('h3', {}, 'Login'), el('div', { className: 'row' },
      el('button', { className: 'b', type: 'button', onclick: showChangePassword }, 'Change password'), el('button', { className: 'b', type: 'button', onclick: close }, 'Log out'))),
  ], el('div', { className: 'ed-bar' }, bar.msg, peek, bar.btn));
  panel.querySelector('.ed-body').scrollTop = at;
  updateBar();
}

function showChangePassword() {
  const pw = newPassword();
  view('Change password', [
    form('Change password', pw.fields, async () => {
      await store.save(token, 'Change editor password', { 'login.json': json(await store.lock(token, pw.read())) });
      message = ['Password changed', 'good']; showEditor();
    }),
    el('div', {}, el('button', { className: 'b', type: 'button', onclick: showEditor }, 'Back')),
  ]);
}

async function publish() {
  const bad = draft.links.find((l) => l.type === 'link' && !l.hidden && !safeUrl(l.url));
  if (bad) { openId = bad.id; message = [`“${bad.title || 'Untitled'}” needs a web address`, 'bad']; return showEditor(); }
  draft.updated = new Date().toISOString();
  const text = json(draft), stamp = draft.updated, used = JSON.stringify(draft);
  const files = { 'content.json': text, 'links.md': store.toMarkdown(draft) };
  for (const [path, i] of Object.entries(newImages)) if (!i.saved && used.includes(path)) files[path] = i.bytes;
  saving = true; dirty = false; message = null; updateBar();
  try {
    const shas = await store.save(token, 'Update links page', files, baseSha);
    baseSha = shas['content.json'];
    for (const path of Object.keys(files)) if (newImages[path]) newImages[path].saved = true;
    saving = false;
    if (!dirty) message = ['Published. Going live, about a minute…', 'good'];
    updateBar();
    waitUntilLive(stamp);
  } catch (e) {
    saving = false; dirty = true;
    if (e instanceof store.KeyError) message = [`${e.message} Log out, then choose “Forgot password”.`, 'bad'];
    else message = [e.message, 'bad'];
    updateBar();
  }
}

async function waitUntilLive(stamp) {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    if (!draft || draft.updated !== stamp) return;
    const live = await fetch(`content.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (live?.updated === stamp) { if (!dirty) { message = ['Live now', 'good']; if (panel?.contains(bar.msg)) updateBar(); } return; }
  }
}

addEventListener('beforeunload', (e) => { if (dirty || saving) e.preventDefault(); });
