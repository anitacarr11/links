// Public page: reads content.json and draws it. The editor loads only when asked for: press I three times, or add #edit.
const svg = (inner, attrs = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" ${attrs}>${inner}</svg>`;
const FILL = 'fill="currentColor"';
export const ICONS = {
  share: svg('<path d="M12 15V3m-4 4 4-4 4 4M7 10H5v11h14V10h-2"/>'),
  more: svg('<circle cx="12" cy="4" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="12" cy="20" r="2.4"/>', FILL),
  close: svg('<path d="M5 5l14 14M19 5 5 19"/>'),
  play: svg('<path d="M7 4v16l13-8z"/>', FILL),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/>'),
};
export const SOCIALS = {
  spotify: ['Spotify', svg('<path d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm5.5 17.3a.75.75 0 0 1-1 .25c-2.8-1.7-6.4-2.1-10.6-1.15a.75.75 0 1 1-.33-1.46c4.6-1.05 8.5-.6 11.7 1.35.35.2.46.66.24 1.01zm1.47-3.27a.94.94 0 0 1-1.3.3c-3.22-1.97-8.13-2.55-11.94-1.4a.94.94 0 1 1-.54-1.79c4.35-1.32 9.76-.68 13.46 1.6.44.27.58.85.32 1.29zm.13-3.4C15.24 8.34 8.87 8.13 5.18 9.25a1.12 1.12 0 1 1-.65-2.15c4.23-1.29 11.27-1.04 15.72 1.6a1.12 1.12 0 1 1-1.15 1.93z"/>', FILL)],
  instagram: ['Instagram', svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>')],
  facebook: ['Facebook', svg('<path d="M13.5 24V13h3.7l.6-4.3h-4.3V6c0-1.2.4-2.1 2.1-2.1h2.3V.2C17.500 0 16.200 0 14.700 0 11.400 0 9.200 2 9.200 5.600v3.100H5.500V13h3.700v11z"/>', FILL)],
  tiktok: ['TikTok', svg('<path d="M16.500 0h-4v16.300a3.400 3.400 0 1 1-2.400-3.300V8.900a7.500 7.500 0 1 0 6.400 7.400V8a9.300 9.300 0 0 0 5.500 1.800V5.800A5.500 5.500 0 0 1 16.500 0z"/>', FILL)],
  youtube: ['YouTube', svg('<path d="M23.500 6.200a3 3 0 0 0-2.100-2.100C19.500 3.500 12 3.500 12 3.500s-7.500 0-9.400.6A3 3 0 0 0 .5 6.200 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.800 3 3 0 0 0 2.100 2.100c1.900.6 9.400.6 9.400.6s7.500 0 9.400-.6a3 3 0 0 0 2.100-2.100A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.800zM9.500 15.600V8.400l6.300 3.600z"/>', FILL)],
  linkedin: ['LinkedIn', svg('<path d="M4 9v11M4 4.500v.01M9 20V9m0 5a4.500 4.500 0 0 1 9 0v6" stroke-width="3"/>')],
  email: ['Email', svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 6 9 7 9-7"/>')],
  website: ['Website', svg('<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2c3 3 4 6.500 4 10s-1 7-4 10c-3-3-4-6.500-4-10s1-7 4-10z"/>')],
};

export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'html') n.innerHTML = v; // only ever used with the fixed icons above
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(Infinity).filter((x) => x != null && x !== false));
  return n;
}

// Only real web, email and phone links are ever made clickable.
export function safeUrl(u) {
  u = (u || '').trim();
  if (!u) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = (/^[^\s/]+@[^\s/]+\.[^\s/]+$/.test(u) ? 'mailto:' : 'https://') + u;
  try {
    const p = new URL(u);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(p.protocol) ? p.href : null;
  } catch { return null; }
}

// Spotify and Apple Podcasts links open in a player on the page.
export function playerFor(url) {
  const href = safeUrl(url);
  if (!href) return null;
  const u = new URL(href);
  const sp = u.hostname === 'open.spotify.com' && u.pathname.match(/\/(show|episode|track|album|playlist)\/(\w+)/);
  if (sp) return { src: `https://open.spotify.com/embed/${sp[1]}/${sp[2]}`, height: 232, name: 'Spotify' };
  if (u.hostname === 'podcasts.apple.com' && /\/id\d+/.test(u.pathname)) {
    const ep = u.searchParams.get('i');
    return { src: `https://embed.podcasts.apple.com${u.pathname}${ep ? `?i=${encodeURIComponent(ep)}` : ''}`, height: ep ? 175 : 450, name: 'Apple Podcasts' };
  }
  return null;
}

export function openSheet(title, ...kids) {
  document.querySelectorAll('dialog').forEach((x) => x.remove()); // only ever one pop-up
  const shut = () => { d.close(); d.remove(); };
  const d = el('dialog', { 'aria-label': title },
    el('div', { className: 'sheet' }, el('h2', {}, title), ...kids),
    el('button', { className: 'close', type: 'button', 'aria-label': 'Close', html: ICONS.close, onclick: shut }));
  d.addEventListener('click', (e) => { if (e.target === d) shut(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return shut;
}

function share(title, url) {
  const box = el('input', { type: 'text', value: url, readOnly: true, 'aria-label': 'Link', onclick: () => box.select() });
  const copy = el('button', { className: 'wide', type: 'button', autofocus: true, onclick: async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; }
    catch { box.focus(); box.select(); ok = document.execCommand('copy'); } // some browsers block the newer way
    copy.textContent = ok ? 'Copied' : 'Selected';
    if (!ok) box.select(); // the link is highlighted, ready to copy by hand
    setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
  } }, 'Copy');
  const q = encodeURIComponent;
  const via = (name, href) => el('a', { className: 'wide light', href, target: '_blank', rel: 'noopener' }, name);
  openSheet(`Share ${title}`,
    el('div', { className: 'copy' }, box, copy),
    el('div', { className: 'via' },
      via('WhatsApp', `https://wa.me/?text=${q(`${title} ${url}`)}`),
      via('Facebook', `https://www.facebook.com/sharer/sharer.php?u=${q(url)}`),
      via('Email', `mailto:?subject=${q(title)}&body=${q(url)}`),
      navigator.share && el('button', { className: 'wide light', type: 'button', onclick: () => navigator.share({ title, url }).catch(() => {}) }, 'More…')));
}

// In the editor (editing = true) a card is drawn the same but does nothing when clicked.
export function card(l, src, editing = false) {
  const href = safeUrl(l.url);
  const player = playerFor(l.url);
  const layout = l.image ? l.layout : l.layout === 'grid' ? 'grid' : 'button';
  const img = () => el('img', { src: src(l.image), alt: '', loading: editing ? 'eager' : 'lazy', decoding: editing ? 'sync' : 'async' });
  const label = el('span', { className: 'label' },
    layout === 'button' && l.image && el('span', { className: `thumb${l.image.endsWith('.svg') ? ' icon' : ''}` }, img()),
    el('span', { className: 'title' }, l.title || (editing ? '' : 'Untitled')),
    l.note && el('span', { className: 'note' }, player && el('span', { html: ICONS.mic, style: 'display:flex' }), el('span', { className: 'note-text' }, l.note)));
  const pic = layout !== 'button' && l.image && el('span', { className: 'pic' }, img(),
    layout === 'featured' && player && el('span', { className: 'play', html: ICONS.play }));
  const go = editing ? el('div', { className: 'go' }, pic, label) : player
    ? el('button', { className: 'go', type: 'button', onclick: () => openSheet(l.title,
        el('iframe', { src: player.src, height: player.height, title: l.title, allow: 'autoplay; clipboard-write; encrypted-media; fullscreen' }),
        el('a', { className: 'wide', href, target: '_blank', rel: 'noopener' }, `Open in ${player.name}`)) }, pic, label)
    : el('a', { className: 'go', ...(href && { href, target: '_blank', rel: 'noopener' }) }, pic, label);
  const cls = ['card', { featured: 'featured', grid: 'tile' }[layout], player && 'playable', l.note && 'has-note', !l.image && 'no-thumb'];
  return el('div', { className: cls.filter(Boolean).join(' '), ...(editing && { 'data-id': l.id }) }, go,
    !editing && href && el('button', { className: 'more', type: 'button', 'aria-label': `Share ${l.title}`, html: ICONS.more, onclick: () => share(l.title, href) }));
}

// Linktree's glass buttons brighten (1.1) and soften (0.9 contrast) whatever is behind them. The background
// here is one flat colour, so working out the result once looks the same and is much lighter on phones.
const glass = (hex) => `rgb(${[1, 3, 5].map((i) => Math.round((Math.min(255, parseInt(hex.slice(i, i + 2), 16) * 1.1) - 127.5) * 0.9 + 127.5)).join(' ')})`;

export function render(c, src = (p) => p, editing = false) {
  const page = document.getElementById('page');
  const root = document.documentElement.style;
  root.setProperty('--bg', c.theme.background);
  root.setProperty('--glass', glass(c.theme.background));
  root.setProperty('--text', c.theme.text);
  root.setProperty('--btn-text', c.theme.buttonText);
  const p = c.profile;
  const links = el('section', { className: 'links', 'aria-label': 'Links' });
  let grid = null; // neighbouring "grid" links share one two-column grid
  for (const l of c.links) {
    if (l.hidden && !editing) continue;
    if (l.type === 'link' && l.layout === 'grid') {
      if (!grid) links.append(grid = el('div', { className: 'grid' }));
      grid.append(card(l, src, editing));
      continue;
    }
    grid = null;
    links.append(l.type === 'heading' ? el('h2', editing ? { 'data-id': l.id } : {}, el('span', { className: 'title' }, l.title)) : card(l, src, editing));
  }
  page.replaceChildren(
    el('header', {},
      el('div', { className: p.photo ? 'hero' : 'hero no-photo' },
        p.photo && el('div', { className: 'hero-photo' }, el('img', { src: src(p.photo), alt: 'Anita Carr' })),
        el('h1', {}, p.name)),
      (p.bio || editing) && el('p', { className: 'bio' }, p.bio),
      el('nav', { className: 'socials', 'aria-label': 'Social links' }, p.socials.filter((s) => editing || (SOCIALS[s.type] && safeUrl(s.url))).map((s) => editing ? el('button', { type: 'button', 'aria-label': `Edit ${SOCIALS[s.type][0]}`, html: SOCIALS[s.type][1] }) :
        el('a', { href: safeUrl(s.url), target: '_blank', rel: 'noopener', 'aria-label': SOCIALS[s.type][0], html: SOCIALS[s.type][1] })))),
    links,
    el('footer', { className: 'foot' }),
    !editing && el('button', { className: 'round', type: 'button', 'aria-label': 'Share this page', html: ICONS.share, onclick: () => share(p.name, location.origin + location.pathname) }) || '');
  page.removeAttribute('aria-busy');
}

async function start() {
  try {
    const r = await fetch('content.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    render(await r.json());
  } catch {
    document.getElementById('page').replaceChildren(el('p', { className: 'plain' }, 'The links didn’t load. Please refresh the page.'));
  }
  const edit = async () => (await import('./editor.js?v=20261210183452')).open();
  const fromHash = () => { if (location.hash === '#edit') edit(); };
  addEventListener('hashchange', fromHash);
  fromHash();
  let presses = [];
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, dialog, [contenteditable]')) return;
    presses = e.key.toLowerCase() === 'i' ? [...presses, e.timeStamp].filter((t) => e.timeStamp - t < 1500) : [];
    if (presses.length >= 3) { presses = []; e.preventDefault(); edit(); }
  });
}
start();
