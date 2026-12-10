// The editor. You work on the page itself: click something to select it, type straight onto it, drag to reorder.
import { el, render, card, openSheet, safeUrl, ICONS, SOCIALS } from './app.js?v=20261210191256';
import * as store from './store.js?v=20261210191256';

const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  up: I('<path d="m6 14 6-6 6 6"/>'), down: I('<path d="m6 10 6 6 6-6"/>'), plus: I('<path d="M12 5v14M5 12h14"/>'),
  undo: I('<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>'), redo: I('<path d="m16 5 4 4-4 4M20 9H10a6 6 0 0 0 0 12h3"/>'),
  copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  eye: I('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: I('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><path d="M4 20 20 4"/>'),
  settings: I('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>'),
  bin: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), picture: I('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.500"/><path d="m4 18 6-5 4 3 3-2 4 4"/>'),
  grip: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="9" cy="6" r="1.800"/><circle cx="15" cy="6" r="1.800"/><circle cx="9" cy="12" r="1.800"/><circle cx="15" cy="12" r="1.800"/><circle cx="9" cy="18" r="1.800"/><circle cx="15" cy="18" r="1.800"/></svg>',
};
const LAYOUTS = { button: 'Button', featured: 'Large picture', grid: 'Half tile' };
const page = document.getElementById('page');
const json = (o) => JSON.stringify(o, null, 2) + '\n';

let opening = false, active = false;
let token, draft, published, baseSha;
let sel = null;              // what is selected: { kind: 'link', id } | { kind: 'social', i } | { kind: 'profile' } | { kind: 'page' } | null
let past = [], future = [], lastKey = null, lastAt = 0;
let saving = false, preview = false, status = null, ui;
const newImages = {};        // path -> { bytes, url } for pictures added in this session
const src = (p) => newImages[p]?.url ?? p;
const link = (id) => draft.links.find((l) => l.id === id);
const dirty = () => active && JSON.stringify(draft) !== published;

/* ---------- Getting in: PIN, then GitHub token ---------- */

export function open() {
  if (opening || active || document.querySelector('dialog')) return;
  if (!document.querySelector('link[href^="editor.css"]')) document.head.append(el('link', { rel: 'stylesheet', href: 'editor.css?v=20261210191256' }));
  const pin = el('input', { className: 'pin', type: 'password', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, autofocus: true, 'aria-label': 'PIN', 'aria-describedby': 'pin-msg' });
  const msg = el('p', { className: 'ed-err', id: 'pin-msg', role: 'alert' });
  let busy = false;
  pin.addEventListener('input', async () => {
    pin.value = pin.value.replace(/\D/g, '');
    if (pin.value) msg.textContent = '';
    if (pin.value.length < 4 || busy) return;
    busy = true; pin.readOnly = true;
    const ok = await store.checkPin(pin.value);
    busy = false; pin.readOnly = false;
    if (!pin.isConnected) return;
    if (!ok) { pin.value = ''; msg.textContent = 'Wrong PIN'; return pin.focus(); }
    shut();
    token = store.key.get();
    if (token) enter(); else askForKey(enter);
  });
  const shut = openSheet('Enter PIN', pin, msg);
  pin.focus();
}

function askForKey(then, why) {
  const [owner, name] = store.REPO.split('/');
  const q = new URLSearchParams({ name: 'Links page editor', description: 'Lets the links page save changes', target_name: owner, expires_in: '365', contents: 'write' });
  const input = el('input', { type: 'password', autocomplete: 'off', required: true, placeholder: 'github_pat_…', autofocus: true });
  const err = el('p', { className: 'ed-err', role: 'alert' }, why ?? '');
  const btn = el('button', { className: 'wide' }, 'Save token');
  const shut = openSheet('Paste your GitHub token',
    el('form', { className: 'key-form', onsubmit: async (e) => {
      e.preventDefault();
      const t = input.value.trim();
      err.textContent = '';
      if (!t.startsWith('github_pat_')) { err.textContent = 'Use a fine-grained token, which starts with github_pat_. Other kinds can reach your whole GitHub account.'; return; }
      btn.disabled = true; btn.textContent = 'Checking…';
      try { await store.checkKey(t); store.key.set(t); token = t; shut(); then(); }
      catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Save token'; }
    } }, el('label', {}, 'GitHub token', input), err, btn),
    el('details', { className: 'how' }, el('summary', {}, 'How to get a token'),
      el('ol', {},
        el('li', {}, 'Open ', el('a', { target: '_blank', rel: 'noopener', href: `https://github.com/settings/personal-access-tokens/new?${q}` }, 'GitHub’s token page'), '.'),
        el('li', {}, `Under Repository access, pick “Only select repositories” and choose ${name}.`),
        el('li', {}, 'Check that Permissions lists Contents as “Read and write”.'),
        el('li', {}, 'Press Generate token, then copy it.'))),
    el('p', { className: 'fine' }, 'It’s saved in this browser only. Don’t do this on a shared computer.'));
  input.focus();
}

async function enter() {
  opening = true;
  try {
    const r = await store.readContent(token);
    draft = r.content; baseSha = r.sha; published = JSON.stringify(draft);
  } catch (e) {
    opening = false;
    if (e instanceof store.KeyError) { store.key.clear(); return askForKey(enter, e.message); }
    return openSheet('Couldn’t open the editor', el('p', { className: 'fine' }, e.message));
  }
  opening = false; active = true; past = []; future = []; sel = null; status = null;
  buildUi();
  document.body.classList.add('editing');
  draw(); inspect();
}

function leave() {
  if (dirty() && !confirm('You have changes that aren’t published. Leave without publishing them?')) return;
  active = false;
  history.replaceState(null, '', location.pathname);
  location.reload();
}

/* ---------- Changes, undo and redo ---------- */

// Call before changing the draft. Quick edits to the same field count as one undo step.
function remember(key = null) {
  const now = Date.now();
  if (!key || key !== lastKey || now - lastAt > 1200) { past.push(JSON.stringify(draft)); if (past.length > 200) past.shift(); }
  future = []; lastKey = key; lastAt = now; status = null;
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(draft));
  draft = JSON.parse(from.pop());
  lastKey = null; status = null;
  if (sel?.kind === 'link' && !link(sel.id)) sel = null;
  if (sel?.kind === 'social' && !draft.profile.socials[sel.i]) sel = null;
  ui.toast.hidden = true;
  draw(); inspect();
}
const undo = () => step(past, future), redo = () => step(future, past);

function change(fn, { key, redraw = draw, panel = true } = {}) {
  remember(key); fn(); redraw(); if (panel) inspect(); refreshBar();
}

function insert(item, at) {
  change(() => { draft.links.splice(at, 0, item); sel = { kind: 'link', id: item.id }; });
  const n = node(item.id);
  n.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const t = n.querySelector('.title');
  t.focus({ preventScroll: true });
  getSelection().selectAllChildren(t);
}
function add(type, layout = 'button', at) {
  const i = sel?.kind === 'link' ? draft.links.findIndex((l) => l.id === sel.id) + 1 : 0;
  insert({ id: crypto.randomUUID(), type, title: type === 'link' ? 'New link' : 'New heading', ...(type === 'link' && { url: '', layout }) }, at ?? i);
}
function remove(l) {
  change(() => { draft.links.splice(draft.links.indexOf(l), 1); sel = null; });
  toast(`Deleted “${l.title || 'Untitled'}”`);
}
function moveTo(l, to) {
  const from = draft.links.indexOf(l);
  to = Math.max(0, Math.min(draft.links.length - 1, to));
  if (from === to) return;
  change(() => {
    draft.links.splice(to, 0, ...draft.links.splice(from, 1));
    // Dropped in the middle of a row of tiles: become a tile, so the row stays together.
    if (l.type === 'link' && draft.links[to - 1]?.layout === 'grid' && draft.links[to + 1]?.layout === 'grid') l.layout = 'grid';
  });
  node(l.id)?.scrollIntoView({ block: 'nearest' });
}
const toggleHidden = (l) => change(() => { if (l.hidden) delete l.hidden; else l.hidden = true; });

/* ---------- Pictures ---------- */

// Shrunk in the browser so the page stays fast, then filed in images/ on publish.
async function storePicture(file, name, max) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('That picture couldn’t be opened. Try a JPG or PNG.'); }
  const k = Math.min(1, max / bmp.width, (max * 2) / bmp.height);
  const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85)); // Safari saves a PNG instead
  const slug = (name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '') || 'picture';
  const path = `images/${slug}-${Date.now().toString(36)}.${blob.type === 'image/webp' ? 'webp' : 'png'}`;
  newImages[path] = { bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
  return path;
}
async function setPicture(target, file) {
  if (!file) return;
  const l = target === 'photo' ? null : link(target);
  try {
    const path = await storePicture(file, l ? l.title : 'profile', l ? 1080 : 1200);
    if (l && !draft.links.includes(l)) return;
    change(() => { if (l) l.image = path; else draft.profile.photo = path; });
  } catch (e) { status = [e.message, 'bad']; refreshBar(); }
}
function choosePicture(target) {
  const f = el('input', { type: 'file', accept: 'image/*', onchange: () => setPicture(target, f.files[0]) });
  f.click();
}

/* ---------- The page ---------- */

const node = (id) => page.querySelector(`[data-id="${CSS.escape(id)}"]`);

function draw() {
  render(draft, src, !preview);
  if (!preview) {
    typeable(page.querySelector('h1'), 'Your name', () => draft.profile, 'name');
    typeable(page.querySelector('.bio'), 'Write a short bio', () => draft.profile, 'bio', true);
    page.querySelector('.hero').append(el('button', { className: 'pic-btn', type: 'button', onclick: () => choosePicture('photo') }, el('span', { html: IC.picture }), draft.profile.photo ? 'Change photo' : 'Add photo'));
    page.querySelector('.socials').append(el('button', { className: 'add-social', type: 'button', 'aria-label': 'Add social icon', title: 'Add social icon', html: IC.plus, onclick: addSocial }));
    for (const l of draft.links) dress(l, node(l.id));
  }
  markSelected();
  refreshBar();
}

// Redraws one link while typing in the side panel, so nothing else on the page flickers.
function drawOne(l) {
  const old = node(l.id);
  if (l.type === 'heading') { old.querySelector('.title').textContent = l.title; return refreshBar(); }
  const n = card(l, src, true);
  old.replaceWith(n); dress(l, n); markSelected(); refreshBar();
}

function dress(l, n) {
  n.classList.toggle('is-hidden', !!l.hidden);
  if (l.type === 'link' && !safeUrl(l.url)) n.classList.add('needs-url');
  typeable(n.querySelector('.title'), l.type === 'link' ? 'Title' : 'Heading', () => l, 'title');
  const note = n.querySelector('.note-text');
  if (note) typeable(note, 'Small text', () => l, 'note');
  n.append(el('span', { className: 'grip', html: IC.grip, title: 'Drag to move' }));
}

// Text you can type on directly.
function typeable(n, hint, owner, key, lines = false) {
  try { n.contentEditable = 'plaintext-only'; } catch { n.contentEditable = 'true'; }
  n.setAttribute('role', 'textbox'); n.setAttribute('aria-label', hint); n.dataset.hint = hint; n.spellcheck = true;
  n.addEventListener('input', () => {
    const o = owner(), v = lines ? n.innerText.replace(/\n$/, '') : n.textContent.replace(/\s*\n\s*/g, ' ');
    if (!v.trim()) n.textContent = ''; // lets the hint show
    remember(`${o.id ?? 'profile'}.${key}`);
    o[key] = v;
    const f = ui.side.querySelector(`[data-field="${key}"]`);
    if (f) f.value = v;
    refreshBar();
  });
  n.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !lines) { e.preventDefault(); n.blur(); } });
  n.addEventListener('paste', (e) => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, lines ? t : t.replace(/\s*\n\s*/g, ' '));
  });
  n.addEventListener('blur', () => { if (key === 'note' && !owner().note && link(owner().id)) { delete owner().note; drawOne(owner()); } });
}

function markSelected() {
  page.querySelectorAll('.sel').forEach((n) => n.classList.remove('sel'));
  page.querySelectorAll('.tools, .after').forEach((n) => n.remove());
  if (!sel || preview) return;
  if (sel.kind === 'social') return page.querySelectorAll('.socials button')[sel.i]?.classList.add('sel');
  if (sel.kind !== 'link') return;
  const l = link(sel.id), n = node(sel.id), i = draft.links.indexOf(l);
  n.classList.add('sel');
  const b = (label, icon, fn, off) => el('button', { type: 'button', 'aria-label': label, title: label, html: icon, disabled: off, onclick: fn });
  n.append(
    el('div', { className: 'tools', role: 'toolbar', 'aria-label': 'Selected item' },
      b('Move up', IC.up, () => moveTo(l, i - 1), i === 0),
      b('Move down', IC.down, () => moveTo(l, i + 1), i === draft.links.length - 1),
      b('Duplicate', IC.copy, () => insert({ ...structuredClone(l), id: crypto.randomUUID() }, i + 1)),
      b(l.hidden ? 'Show on page' : 'Hide from page', l.hidden ? IC.eye : IC.eyeOff, () => toggleHidden(l)),
      b('Delete', IC.bin, () => remove(l))),
    el('button', { className: 'after', type: 'button', 'aria-label': 'Add a link below', title: 'Add a link below', html: IC.plus, onclick: () => add('link', l.layout === 'grid' ? 'grid' : 'button', i + 1) }));
}

function select(next) {
  if (JSON.stringify(next) === JSON.stringify(sel)) return;
  sel = next; markSelected(); inspect();
}

page.addEventListener('click', (e) => {
  if (!active || preview || e.target.closest('.tools, .after, .pic-btn, .add-social')) return;
  const item = e.target.closest('[data-id]'), social = e.target.closest('.socials button');
  if (item) select({ kind: 'link', id: item.dataset.id });
  else if (social) select({ kind: 'social', i: [...social.parentElement.children].indexOf(social) });
  else if (e.target.closest('header')) select({ kind: 'profile' });
  else select(null);
});
page.addEventListener('focusin', (e) => {
  if (!active || preview || !e.target.isContentEditable) return;
  const item = e.target.closest('[data-id]');
  // On a phone the panel would cover what you're typing, so it opens on tap, not on focus.
  if (item && sel?.id !== item.dataset.id) select({ kind: 'link', id: item.dataset.id });
});

/* Drag to reorder. A mouse can grab any part of an item except its text; fingers use the dots, so scrolling still works. */
page.addEventListener('pointerdown', (e) => {
  if (!active || preview || e.button !== 0) return;
  const n = e.target.closest('[data-id]');
  if (!n || e.target.closest('.tools, .after, [contenteditable]')) return;
  if (e.pointerType !== 'mouse' && !e.target.closest('.grip')) return;
  e.preventDefault();
  const l = link(n.dataset.id), x0 = e.clientX, y0 = e.clientY;
  let ghost = null, line = null, target = null, px = x0, py = y0, raf = 0;
  const place = () => {
    ghost.style.translate = `${px - x0}px ${py - y0}px`;
    const items = [...page.querySelectorAll('[data-id]')].filter((m) => m !== n);
    let best = null, bd = Infinity;
    for (const m of items) {
      const r = m.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
      if (d < bd) { bd = d; best = [m, r]; }
    }
    if (!best) return;
    const [m, r] = best, tile = m.classList.contains('tile');
    const before = tile ? px < r.left + r.width / 2 : py < r.top + r.height / 2;
    target = { id: m.dataset.id, before };
    Object.assign(line.style, tile
      ? { left: `${(before ? r.left - 8.5 : r.right + 5.5)}px`, top: `${r.top}px`, width: '3px', height: `${r.height}px` }
      : { left: `${r.left}px`, top: `${(before ? r.top - 8.5 : r.bottom + 5.5)}px`, width: `${r.width}px`, height: '3px' });
  };
  const roll = () => { // scroll when held near the top or bottom edge
    const v = py < 120 ? py - 120 : py > innerHeight - 80 ? py - innerHeight + 80 : 0;
    if (v) { scrollBy(0, v / 6); place(); }
    raf = requestAnimationFrame(roll);
  };
  const move = (ev) => {
    px = ev.clientX; py = ev.clientY;
    if (!ghost) {
      if (Math.hypot(px - x0, py - y0) < 6) return;
      document.activeElement?.blur();
      const r = n.getBoundingClientRect();
      ghost = n.cloneNode(true);
      ghost.removeAttribute('data-id'); ghost.classList.add('ghost'); ghost.classList.remove('sel');
      ghost.querySelectorAll('.tools, .after').forEach((t) => t.remove());
      Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      line = el('div', { className: 'drop-line' });
      document.body.append(ghost, line); document.body.classList.add('dragging'); n.classList.add('lifted');
      raf = requestAnimationFrame(roll);
    }
    place();
  };
  const end = (drop) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true);
    cancelAnimationFrame(raf);
    if (!ghost) return;
    ghost.remove(); line.remove(); document.body.classList.remove('dragging'); n.classList.remove('lifted');
    const swallow = (c) => c.stopPropagation(); // letting go isn't a click
    addEventListener('click', swallow, true); setTimeout(() => removeEventListener('click', swallow, true), 0);
    if (!drop || !target) return;
    const from = draft.links.indexOf(l);
    let to = draft.links.findIndex((q) => q.id === target.id) + (target.before ? 0 : 1);
    if (from < to) to--;
    sel = { kind: 'link', id: l.id };
    if (to === from) { markSelected(); inspect(); } else moveTo(l, to);
  };
  const up = () => end(true), cancel = () => end(false), esc = (k) => { if (k.key === 'Escape') { k.stopPropagation(); end(false); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', esc, true);
});

/* Drop a picture file onto a link or the photo. */
const dropTarget = (e) => {
  if (!active || ![...(e.dataTransfer?.types ?? [])].includes('Files')) return null;
  const item = e.target.closest?.('[data-id].card');
  return item ? [item.dataset.id, item] : e.target.closest?.('.hero') ? ['photo', page.querySelector('.hero')] : ['', null];
};
const clearDrop = () => page.querySelectorAll('.drop-here').forEach((n) => n.classList.remove('drop-here'));
addEventListener('dragover', (e) => { const t = dropTarget(e); if (!t) return; e.preventDefault(); clearDrop(); if (!preview) t[1]?.classList.add('drop-here'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) clearDrop(); });
addEventListener('drop', (e) => { const t = dropTarget(e); if (!t) return; e.preventDefault(); clearDrop(); if (t[0] && !preview) setPicture(t[0], e.dataTransfer.files[0]); });

/* ---------- Bar, side panel and messages ---------- */

function buildUi() {
  const b = (label, icon, fn) => el('button', { className: 'b sq', type: 'button', 'aria-label': label, title: label, html: icon, onclick: fn });
  ui = {
    undo: b('Undo', IC.undo, undo), redo: b('Redo', IC.redo, redo),
    msg: el('span', { className: 'ed-msg', role: 'status' }),
    preview: el('button', { className: 'b', type: 'button', onclick: () => { preview = !preview; document.body.classList.toggle('previewing', preview); draw(); inspect(); } }),
    publish: el('button', { className: 'b main', type: 'button', onclick: publish }),
    side: el('aside', { className: 'ed-side', 'aria-label': 'Details' }),
    toast: el('div', { className: 'toast', role: 'status', hidden: true }),
  };
  const menu = el('div', { className: 'menu', id: 'add-menu', popover: 'auto' },
    [['Link', 'link', 'button'], ['Large picture link', 'link', 'featured'], ['Half tile link', 'link', 'grid'], ['Heading', 'heading']].map(([label, type, layout]) =>
      el('button', { type: 'button', onclick: () => { menu.hidePopover(); if (preview) ui.preview.click(); add(type, layout); } }, label)));
  const addBtn = el('button', { className: 'b add', type: 'button', popovertarget: 'add-menu' }, el('span', { html: IC.plus }), 'Add');
  document.body.append(
    el('div', { className: 'ed-bar', role: 'toolbar', 'aria-label': 'Editor' }, addBtn, ui.undo, ui.redo, el('button', { className: 'b sq only-small', type: 'button', 'aria-label': 'Page settings', title: 'Page settings', html: IC.settings, onclick: () => { if (!preview) select({ kind: 'page' }); } }), ui.msg, ui.preview, ui.publish, b('Close editor', ICONS.close, leave)),
    menu, ui.side, ui.toast);
}

function refreshBar() {
  const d = dirty();
  const [text, cls] = saving ? ['Publishing…', ''] : status ?? [d ? 'Not published yet' : 'All published', ''];
  ui.msg.textContent = ui.msg.title = text; ui.msg.className = `ed-msg ${cls}`;
  ui.undo.disabled = !past.length || preview; ui.redo.disabled = !future.length || preview;
  ui.publish.disabled = !d || saving; ui.publish.textContent = 'Publish';
  ui.preview.textContent = preview ? 'Edit' : 'Preview';
}

let toastTimer;
function toast(text) {
  ui.toast.replaceChildren(el('span', {}, text), el('button', { type: 'button', onclick: undo }, 'Undo'));
  ui.toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 7000);
}

function field(label, o, key, { tag = 'input', redraw = draw, undoKey, ...more } = {}) {
  const n = el(tag, { ...(tag === 'input' && { type: 'text' }), value: o[key] ?? '', 'data-field': key, ...more, oninput: () => change(() => {
    if (n.value || key !== 'note') o[key] = n.value; else delete o[key];
  }, { key: undoKey ?? `${o.id ?? 'page'}.${key}`, redraw, panel: false }) });
  return el('label', {}, label, n);
}

function pictureField(target, path, remove) {
  return el('div', { className: 'pic-field' },
    el('button', { className: 'pic-box', type: 'button', 'aria-label': path ? 'Change picture' : 'Add picture', onclick: () => choosePicture(target) }, path ? el('img', { src: src(path), alt: '' }) : el('span', { html: IC.picture })),
    el('div', {}, el('button', { className: 'b', type: 'button', onclick: () => choosePicture(target) }, path ? 'Change picture' : 'Add picture'),
      path && el('button', { className: 'b quiet', type: 'button', onclick: () => change(remove) }, 'Remove')));
}

function addSocial() {
  const used = draft.profile.socials.map((s) => s.type);
  const type = Object.keys(SOCIALS).find((t) => !used.includes(t)) ?? 'website';
  change(() => { draft.profile.socials.push({ type, url: '' }); sel = { kind: 'social', i: draft.profile.socials.length - 1 }; });
  ui.side.querySelector('[data-field=url]').focus();
}

function inspect() {
  const p = draft.profile, t = draft.theme;
  let title, body;
  if (sel?.kind === 'link') {
    const l = link(sel.id), one = { redraw: () => drawOne(l) };
    title = l.type === 'link' ? 'Link' : 'Heading';
    const test = el('a', { className: 'test', target: '_blank', rel: 'noopener' }, 'Test link');
    const check = () => { const u = safeUrl(l.url); test.hidden = !u; if (u) test.href = u; };
    check();
    body = l.type === 'heading' ? [field('Heading', l, 'title', one)] : [
      field('Title', l, 'title', one),
      el('div', { className: 'with-test' }, field('Web address', l, 'url', { redraw: () => { drawOne(l); check(); }, inputMode: 'url', placeholder: 'https://', autocapitalize: 'off', spellcheck: false }), test),
      field('Small text (optional)', l, 'note', one),
      el('fieldset', {}, el('legend', {}, 'Style'), el('div', { className: 'styles' }, Object.entries(LAYOUTS).map(([k, name]) =>
        el('button', { type: 'button', className: `style ${k}`, 'aria-pressed': String(l.layout === k), onclick: () => change(() => { l.layout = k; }) }, el('i', {}), name)))),
      l.layout === 'featured' && !l.image && el('p', {}, 'Add a picture to see the large style.'),
      pictureField(l.id, l.image, () => { delete l.image; }),
    ];
    const shown = el('input', { type: 'checkbox', checked: !l.hidden, onchange: () => toggleHidden(l) });
    body.push(el('label', { className: 'check' }, shown, 'Show on the page'),
      el('button', { className: 'b red', type: 'button', onclick: () => remove(l) }, l.type === 'link' ? 'Delete link' : 'Delete heading'));
  } else if (sel?.kind === 'social') {
    const s = p.socials[sel.i], i = sel.i;
    title = 'Social icon';
    body = [
      el('div', { className: 'icons', role: 'group', 'aria-label': 'Icon' }, Object.entries(SOCIALS).map(([k, [name, svg]]) =>
        el('button', { type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(s.type === k), html: svg, onclick: () => change(() => { s.type = k; }) }))),
      field(s.type === 'email' ? 'Email address' : 'Web address', s, 'url', { undoKey: `social${i}`, inputMode: s.type === 'email' ? 'email' : 'url', autocapitalize: 'off', spellcheck: false }),
      !safeUrl(s.url) && el('p', {}, 'Visitors only see this icon once it has an address.'),
      el('button', { className: 'b red', type: 'button', onclick: () => { change(() => { p.socials.splice(i, 1); sel = null; }); toast('Removed icon'); } }, 'Remove icon')];
  } else if (sel?.kind === 'profile') {
    title = 'Profile';
    body = [pictureField('photo', p.photo, () => { delete p.photo; }), field('Name', p, 'name'), field('Bio', p, 'bio', { tag: 'textarea' })];
  } else {
    title = 'Page';
    const colour = (label, key) => field(label, t, key, { type: 'color' });
    body = [
      el('p', {}, 'Click anything on the page to change it. Drag the dots to move it.'),
      el('fieldset', {}, el('legend', {}, 'Colours'), el('div', { className: 'cols' }, colour('Background', 'background'), colour('Text', 'text'), colour('Button text', 'buttonText'))),
      el('fieldset', {}, el('legend', {}, 'This browser'),
        el('button', { className: 'b', type: 'button', onclick: () => { if (!confirm('Remove the saved GitHub token from this browser? You’ll need to paste one to edit again.')) return; store.key.clear(); leave(); } }, 'Remove saved token'))];
  }
  ui.side.classList.toggle('open', !!sel);
  ui.side.replaceChildren(el('div', { className: 'ed-title' }, el('b', {}, title), sel ? el('button', { className: 'b sq', type: 'button', 'aria-label': 'Done', html: ICONS.close, onclick: () => select(null) }) : ''),
    el('div', { className: 'ed-body' }, ...body.filter(Boolean)));
}

addEventListener('keydown', (e) => {
  if (!active || document.querySelector('dialog')) return;
  const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey;
  if (cmd && k === 's') { e.preventDefault(); if (!ui.publish.disabled) publish(); }
  else if (cmd && (k === 'z' || k === 'y') && !preview) { e.preventDefault(); document.activeElement?.blur(); if (k === 'y' || e.shiftKey) redo(); else undo(); }
  else if (e.key === 'Escape' && !document.querySelector(':popover-open')) { document.activeElement?.blur(); select(null); }
});

/* ---------- Publishing ---------- */

async function publish() {
  document.activeElement?.blur();
  const bad = draft.links.find((l) => l.type === 'link' && !l.hidden && !safeUrl(l.url));
  if (bad) {
    if (preview) ui.preview.click();
    select({ kind: 'link', id: bad.id });
    status = ['Add a web address to this link, or hide it', 'bad']; refreshBar();
    node(bad.id).scrollIntoView({ block: 'center' });
    return ui.side.querySelector('[data-field=url]').focus();
  }
  const stamp = new Date().toISOString();
  const out = { ...structuredClone(draft), updated: stamp }, snapshot = JSON.stringify(draft);
  const files = { 'content.json': json(out), 'links.md': store.toMarkdown(out) };
  for (const [path, i] of Object.entries(newImages)) if (!i.saved && snapshot.includes(path)) files[path] = i.bytes;
  saving = true; status = null; refreshBar();
  try {
    const shas = await store.save(token, 'Update links page', files, baseSha);
    baseSha = shas['content.json'];
    for (const path of Object.keys(files)) if (newImages[path]) newImages[path].saved = true;
    published = snapshot; saving = false;
    status = dirty() ? null : ['Published, going live…', 'good'];
    refreshBar(); waitUntilLive(stamp);
  } catch (e) {
    saving = false; status = [e.message, 'bad']; refreshBar();
    if (e instanceof store.KeyError) askForKey(publish, `${e.message} Your changes are still here; paste a new token to publish them.`);
  }
}

async function waitUntilLive(stamp) {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const live = await fetch(`content.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (live?.updated === stamp) { if (!dirty() && !saving) { status = ['Live now', 'good']; refreshBar(); } return; }
    if (live?.updated > stamp) return;
  }
}

addEventListener('beforeunload', (e) => { if (dirty() || saving) e.preventDefault(); });
