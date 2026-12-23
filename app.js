// Quote page. Quotes come from index.md and colours from colors.json,
// so adding a quote never means editing this file.
const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const still = window.matchMedia('(prefers-reduced-motion: reduce)');
const system = window.matchMedia('(prefers-color-scheme: dark)');
const load = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };

let themes = null;
let quotes = [];
let order = [];    // shuffled positions: the first is the top quote at load
let featured = 0;  // quote shown in the top card
let picks = [];    // quotes shown in the six cards
let showAll = false;
const BATCH = 24;  // cards added by each "Load more"
let limit = BATCH;
let busy = false;
let liquid = null;
let theme = load('quotes-theme') || 'default';
let dark = load('quotes-mode') ? load('quotes-mode') === 'dark' : system.matches;

// ---- Quotes ----
// A quote is a bullet ("- text") or a blockquote line ("> text").
// If the file has neither, each paragraph is a quote.
function parseQuotes(markdown) {
  const body = markdown.replace(/^\uFEFF/, '').replace(/\r/g, '')
    .replace(/^---\n[\s\S]*?\n---\n/, '').replace(/<!--[\s\S]*?-->|%%[\s\S]*?%%/g, '');
  const heading = body.match(/^#\s+(.+)$/m);
  const lines = body.split('\n').filter((line) => !/^\s*#/.test(line));
  const marked = /^\s*(?:(?:>\s*)+(?:[-*+]\s+|\d+\.\s+)?|[-*+]\s+|\d+\.\s+)/;
  let found = lines.filter((line) => marked.test(line)).map((line) => line.replace(marked, ''));
  if (!found.length) found = lines.join('\n').split(/\n\s*\n/).map((p) => p.replace(/\n/g, ' '));
  const clean = (text) => text
    .replace(/^\[![a-z]+\][+-]?\s*/i, '')                  // Obsidian callout marker
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')      // [[link|label]]
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')                // [label](url)
    .replace(/(\*\*|__|==|~~)(.*?)\1/g, '$2')               // bold, highlight, strike
    .replace(/\*([^*]+)\*/g, '$1')                           // italic
    .trim();
  return { title: heading && clean(heading[1]), quotes: found.map(clean).filter(Boolean) };
}

function shuffled() {
  const a = quotes.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// textContent only, so nothing in the Markdown can run as code
function fill(element, text) {
  element.replaceChildren(...text.split(' ').map((word) => {
    const span = document.createElement('span');
    span.dataset.word = '';
    span.textContent = word + ' ';
    return span;
  }));
}

function renderTop() {
  fill($('quote'), quotes[featured]);
  $('quote').classList.toggle('long', quotes[featured].length > 80);  // smaller on phones
}

// A different quote for the top card, avoiding the ones already in the cards
function nextTop() {
  const others = shuffled().filter((i) => i !== featured);
  const hidden = showAll ? [] : others.filter((i) => !picks.includes(i));
  const pool = hidden.length ? hidden : others;
  return pool.length ? pool[0] : featured;
}

// Ignores capitals, accents and curly apostrophes, so typing is forgiving
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'");

// Quotes that contain every word typed into the search box
function matches() {
  const words = plain($('search').value).split(/\s+/).filter(Boolean);
  if (!words.length) return quotes;
  return quotes.filter((text) => {
    const haystack = plain(text);
    return words.every((word) => haystack.includes(word));
  });
}

function makeCard(text) {
  const card = document.createElement('div');
  card.className = 'card';
  const inner = document.createElement('div');
  inner.dataset.swap = '';
  fill(inner, text);
  card.append(inner);
  return card;
}

// Cards that were not on screen a moment ago rise into place, one after another
function riseIn(cards, before) {
  if (still.matches) return;
  cards.filter((card) => !before.has(card.textContent)).slice(0, 12).forEach((card, i) => {
    card.animate(
      [{ opacity: 0, filter: 'blur(10px)', transform: 'translateY(24px)' }, { opacity: 1, filter: 'blur(0px)', transform: 'none' }],
      { duration: 550, delay: 120 + i * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }
    );
  });
}

// Runs a layout change, then glides the top of the page from where it was
function glide(change) {
  const parts = [document.querySelector('header'), $('hero'), $('tools')];
  const from = parts.map((part) => part.getBoundingClientRect().top);
  parts.forEach((part) => part.getAnimations().forEach((a) => a.cancel()));
  change();
  if (still.matches) return;
  parts.forEach((part, i) => {
    let dy = from[i] - part.getBoundingClientRect().top;
    dy = Math.max(-innerHeight, Math.min(innerHeight, dy));
    if (dy) part.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], { duration: 600, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
}

function renderList(animate) {
  const before = new Set([...$('list').children].map((card) => card.textContent));
  const searching = $('search').value.trim() !== '';
  const full = showAll || searching;  // typing searches everything, expanded or not
  const found = full ? matches() : picks.map((i) => quotes[i]);
  const shown = full ? found.slice(0, limit) : found;
  $('list').replaceChildren(...shown.map(makeCard));
  updateProgress();  // measured before the cards start moving
  if (animate) riseIn([...$('list').children], before);
  $('list').classList.toggle('searching', searching);
  document.querySelector('main').classList.toggle('full', full);
  $('tools').classList.toggle('active', full);
  $('more').hidden = !full || found.length <= limit;
  $('all').hidden = full || quotes.length <= 7;
  $('fewer').hidden = !showAll;
  // The closing line belongs after the last quote of the full list, nowhere else
  $('ending').hidden = !(showAll && !searching && limit >= quotes.length);
  $('count').textContent = !full ? ''
    : !found.length ? 'No quotes match'
    : searching ? found.length + ' of ' + quotes.length + ' quotes'
    : shown.length + ' of ' + quotes.length + ' shown';
}

function render() {
  renderTop();
  renderList();
  $('shuffle').hidden = quotes.length < 2;
  $('copy').hidden = false;
  $('tools').hidden = quotes.length <= 7;
  $('all').textContent = 'See all ' + quotes.length + ' quotes';
  $('ending').textContent = quotes.length + ' quotes, and still collecting.';
  $('hint').hidden = quotes.length < 2;
}

function expand(open) {
  showAll = open;
  limit = BATCH;
  $('search').value = '';
  render();
  if (open) {
    $('tools').scrollIntoView({ block: 'start' });
    // Phones would pop up the keyboard if the search box took focus
    $(matchMedia('(pointer: fine)').matches ? 'search' : 'fewer').focus({ preventScroll: true });
  } else {
    $('all').scrollIntoView({ block: 'end' });
    $('all').focus({ preventScroll: true });
  }
}

function loadMore() {
  const first = limit;
  limit += BATCH;
  renderList(true);
  // Keyboard users carry on from the first new card
  const card = $('list').children[first];
  if (card) { card.tabIndex = -1; card.focus({ preventScroll: true }); }
}

// ---- Position in the full list ----
// Counts the cards down to the bottom of the window, against every quote
// (not only the ones loaded), so "Load more" never moves the line backwards
function updateProgress() {
  const bar = $('progress');
  const visible = showAll && $('search').value.trim() === '';
  bar.hidden = !visible;
  if (!visible) return;
  let reached = 0;
  for (const card of $('list').children) {
    const box = card.getBoundingClientRect();
    reached += Math.max(0, Math.min(1, (window.innerHeight - box.top) / box.height));
  }
  bar.firstElementChild.style.transform = 'scaleX(' + reached / quotes.length + ')';
  bar.setAttribute('aria-valuemax', quotes.length);
  bar.setAttribute('aria-valuenow', Math.round(reached));
}

// ---- Cards appear as you scroll to them ----
function revealOnScroll() {
  if (still.matches || !window.IntersectionObserver) return;
  const cards = [...$('list').children];
  cards.forEach((card) => card.classList.add('wait'));
  const watch = () => {
    const seen = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((e) => {
        e.target.classList.remove('wait');
        seen.unobserve(e.target);
      });
    }, { threshold: 0.15 });
    cards.forEach((card) => seen.observe(card));
  };
  // Nothing appears until the visitor has actually scrolled
  if (window.scrollY > 0) watch();
  else window.addEventListener('scroll', watch, { once: true, passive: true });
}

// ---- Word blur ----
function animateWords(show, selector = '[data-swap]') {
  const clear = { opacity: 1, filter: 'blur(0px)' };
  const soft = { opacity: 0, filter: 'blur(12px)' };
  const runs = [];
  document.querySelectorAll(selector).forEach((box) => {
    box.querySelectorAll('[data-word]').forEach((word, i) => {
      word.getAnimations().forEach((a) => a.cancel());
      // Delays are capped so long quotes do not take forever
      runs.push(word.animate(show ? [soft, clear] : [clear, soft], show
        ? { duration: 300, delay: Math.min(i * 50, 900), fill: 'backwards' }
        : { duration: 220, delay: Math.min(i * 20, 300), fill: 'forwards' }));
    });
  });
  return Promise.all(runs.map((a) => a.finished));
}

async function shuffle() {
  if (busy) return;
  busy = true;
  try {
    if (!still.matches) await animateWords(false, '#quote');
    featured = nextTop();
    renderTop();
    if (!still.matches) await animateWords(true, '#quote');
  } finally {
    busy = false;
  }
}

// ---- Copy ----
let copyTimer;

// Older browsers, and pages not on https, have no clipboard API
function copyOldWay(text) {
  const box = document.createElement('textarea');
  box.value = text;
  box.style.position = 'fixed';
  box.style.opacity = '0';
  const back = document.activeElement;
  document.body.append(box);
  box.select();
  const done = document.execCommand('copy');
  box.remove();
  if (back) back.focus({ preventScroll: true });
  return done;
}

// Puts text on the clipboard and says whether it worked
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    return copyOldWay(text);
  }
}

let mailTimer;
async function copyMail() {
  const button = $('copy-mail');
  const address = button.dataset.address;
  const done = await copyText(address);
  const label = button.querySelector('span');
  // If copying is blocked, show the address so it can still be typed
  label.textContent = done ? 'Copied' : address;
  $('copied').textContent = done ? 'Gmail address copied' : 'Copy failed. The address is ' + address;
  clearTimeout(mailTimer);
  mailTimer = setTimeout(() => { label.textContent = 'Copy Gmail'; $('copied').textContent = ''; }, done ? 1600 : 6000);
}

async function copyQuote() {
  const text = quotes[featured];
  const done = await copyText(text);
  const message = done ? 'Copied' : 'Copy failed';
  $('copy').textContent = $('copied').textContent = message;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { $('copy').textContent = 'Copy'; $('copied').textContent = ''; }, 1600);
}

// ---- Themes ----
const alpha = (hex, a) => 'rgba(' + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',') + ',' + a + ')';
const label = (name) => name.replace(/([A-Z0-9]+)/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const current = () => themes[theme][dark ? 'dark' : 'light'];

// Every colour variable for one theme in one mode
function lookFor(mode) {
  const c = themes[theme][mode];
  const vars = {};
  for (const [key, value] of Object.entries(c)) vars['--' + key] = value;
  vars['--glass'] = alpha(c.surface, 0.55);
  vars['--edge'] = mode === 'dark' ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.9)';
  vars['--glow'] = '0 0 24px ' + alpha(c.accent, mode === 'dark' ? 0.45 : 0.3) + ', 0 32px 48px -16px ' + alpha(c.accent, 0.55);
  return vars;
}

function applyLook() {
  const look = { light: lookFor('light'), dark: lookFor('dark') };
  for (const [name, value] of Object.entries(look[dark ? 'dark' : 'light'])) root.style.setProperty(name, value);
  // Kept for the script in index.html, which runs before the colour file arrives
  save('quotes-look', JSON.stringify(look));
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.classList.toggle('dark', dark);
  const next = dark ? 'Switch to light mode' : 'Switch to dark mode';
  $('mode').setAttribute('aria-label', next);
  $('mode').title = next;
  $('themes').querySelectorAll('button').forEach((button) => {
    const p = themes[button.dataset.theme][dark ? 'dark' : 'light'];
    button.setAttribute('aria-pressed', String(button.dataset.theme === theme));
    button.firstElementChild.style.background =
      'linear-gradient(135deg, ' + p.background + ' 0 40%, ' + p.accent + ' 40% 70%, ' + p.flow2 + ' 70%)';
  });
  if (liquid) liquid.redraw();
}

// Circular reveal that starts at the button which was pressed
function reveal(button, change) {
  const update = () => { change(); applyLook(); };
  if (!document.startViewTransition || still.matches) return update();
  const r = button.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--x', x + 'px');
  root.style.setProperty('--y', y + 'px');
  root.style.setProperty('--far', far + 140 + 'px');
  document.startViewTransition(update).ready.catch(() => {});
}

function buildPicker() {
  $('themes').replaceChildren(...Object.keys(themes).map((name) => {
    const button = document.createElement('button');
    button.dataset.theme = name;
    const chip = document.createElement('span');
    chip.className = 'chip';
    const text = document.createElement('span');
    text.textContent = label(name);
    button.append(chip, text);
    button.addEventListener('click', () => {
      save('quotes-theme', name);
      reveal(button, () => { theme = name; });
    });
    return button;
  }));
}

function openPicker(open) {
  const panel = $('themes');
  const wasOpen = panel.classList.contains('open');
  panel.classList.toggle('open', open);
  $('backdrop').hidden = !open;
  $('palette').setAttribute('aria-expanded', String(open));
  if (open) {
    // Bring the current theme into view and put the keyboard on it
    const chosen = panel.querySelector('[aria-pressed="true"]');
    if (!chosen) return;
    panel.scrollTop = chosen.offsetTop - (panel.clientHeight - chosen.offsetHeight) / 2;
    chosen.focus({ preventScroll: true });
  } else if (wasOpen) {
    $('palette').focus({ preventScroll: true });
  }
}

// ---- "Find me here" panel ----
function openLinks(open) {
  const wasOpen = $('links').classList.contains('open');
  $('links').classList.toggle('open', open);
  $('links-backdrop').hidden = !open;
  $('find-button').setAttribute('aria-expanded', String(open));
  // Keyboard focus follows the panel in and back out
  if (open) $('links').querySelector('a').focus({ preventScroll: true });
  else if (wasOpen) $('find-button').focus({ preventScroll: true });
}

// ---- Liquid background ----
function startLiquid(canvas, getColors) {
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return null;
  const vert = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const frag = [
    'precision highp float;',
    'uniform vec2 res, mouse; uniform float time, strength;',
    'uniform vec3 bg, c1, c2; uniform vec3 rip[6];',
    'void main(){',
    '  float unit = min(res.x, res.y);',
    '  vec2 p = (gl_FragCoord.xy - 0.5 * res) / unit;',
    '  vec2 m = (gl_FragCoord.xy - mouse) / unit;',
    '  p += 0.12 * m * exp(-dot(m, m) * 14.0);',
    '  for (int i = 0; i < 6; i++) {',
    '    vec2 d = (gl_FragCoord.xy - rip[i].xy) / unit;',
    '    float r = length(d), age = rip[i].z, s = r - age * 0.45;',
    '    p += d / max(r, 0.001) * sin(s * 40.0) * 0.03 * exp(-s * s * 60.0 - age * 1.3);',
    '  }',
    '  float t = time * 0.12;',
    '  vec2 q = p * 1.4;',
    '  for (float i = 1.0; i < 5.0; i += 1.0) {',
    '    q.x += 0.55 / i * sin(i * 1.7 * q.y + t * 1.3 + i);',
    '    q.y += 0.45 / i * cos(i * 1.5 * q.x - t + i * 2.0);',
    '  }',
    '  float a = pow(0.5 + 0.5 * sin(q.x * 2.6 + q.y * 1.4), 3.0);',
    '  float b = pow(0.5 + 0.5 * sin(q.y * 3.1 - q.x * 1.2 + 2.0), 4.0);',
    '  vec3 col = mix(bg, c1, a * strength);',
    '  col = mix(col, c2, b * strength);',
    '  col += (a * b) * 0.12 * strength;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = {};
  for (const n of ['res', 'mouse', 'time', 'strength', 'bg', 'c1', 'c2', 'rip']) u[n] = gl.getUniformLocation(prog, n);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SCALE = 0.6;
  const mouse = [-9999, -9999];
  const ripples = [];
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) * canvas.width / r.width, (r.bottom - e.clientY) * canvas.height / r.height];
  };
  const move = (e) => { const [x, y] = toCanvas(e); mouse[0] = x; mouse[1] = y; };
  const down = (e) => {
    if (still.matches) return;
    const [x, y] = toCanvas(e);
    ripples.push({ x, y, born: performance.now() });
    if (ripples.length > 6) ripples.shift();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerdown', down);
  const draw = (now) => {
    const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
    const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const c = getColors();
    const data = new Float32Array(18).fill(-9999);
    ripples.forEach((r, i) => data.set([r.x, r.y, (now - r.born) / 1000], i * 3));
    gl.uniform2f(u.res, w, h);
    gl.uniform2f(u.mouse, still.matches ? -9999 : mouse[0], still.matches ? -9999 : mouse[1]);
    gl.uniform1f(u.time, still.matches ? 8 : now / 1000);
    gl.uniform1f(u.strength, c.strength);
    gl.uniform3fv(u.bg, rgb(c.bg));
    gl.uniform3fv(u.c1, rgb(c.c1));
    gl.uniform3fv(u.c2, rgb(c.c2));
    gl.uniform3fv(u.rip, data);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  let frame = requestAnimationFrame(function loop(now) { draw(now); frame = requestAnimationFrame(loop); });
  return {
    redraw: () => draw(performance.now()),
    stop: () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
    }
  };
}

// ---- Start ----
$('palette').addEventListener('click', () => { openLinks(false); $('palette').focus({ preventScroll: true }); openPicker(!$('themes').classList.contains('open')); });
$('find-button').addEventListener('click', () => { openPicker(false); openLinks(!$('links').classList.contains('open')); });
$('links-backdrop').addEventListener('click', () => openLinks(false));
$('backdrop').addEventListener('click', () => openPicker(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { openPicker(false); openLinks(false); } });
$('mode').addEventListener('click', () => {
  if (!themes) return;
  save('quotes-mode', dark ? 'light' : 'dark');
  reveal($('mode'), () => { dark = !dark; });
});
system.addEventListener('change', (e) => {
  if (themes && !load('quotes-mode')) { dark = e.matches; applyLook(); }
});
$('shuffle').addEventListener('click', shuffle);
$('copy').addEventListener('click', copyQuote);
$('copy-mail').addEventListener('click', copyMail);
$('all').addEventListener('click', () => expand(true));
$('fewer').addEventListener('click', () => expand(false));
$('more').addEventListener('click', loadMore);
$('hint').addEventListener('click', () => {
  $('list').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'start' });
});
// The scroll hint has done its job once the visitor starts scrolling
const fadeHint = () => $('hint').classList.toggle('gone', window.scrollY > 20);
window.addEventListener('scroll', fadeHint, { passive: true });
window.addEventListener('scroll', updateProgress, { passive: true });
window.addEventListener('resize', updateProgress);
fadeHint();
$('search').addEventListener('input', () => {
  glide(() => {
    const was = $('list').classList.contains('searching');
    limit = BATCH;
    renderList(true);
    const now = $('list').classList.contains('searching');
    if (!was && now) $('tools').scrollIntoView({ block: 'start' });
    // Clearing the box goes back to the first screen
    if (was && !now && !showAll) window.scrollTo(0, 0);
  });
});
$('hero').addEventListener('pointermove', spotlight);
$('hero').addEventListener('pointerdown', spotlight);

function spotlight(e) {
  const r = $('hero').getBoundingClientRect();
  $('hero').querySelectorAll('.spot > div').forEach((el) => {
    el.style.setProperty('--sx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--sy', (e.clientY - r.top) + 'px');
  });
}

// 'no-cache' makes the browser check for a newer file, so new quotes appear
async function get(file) {
  const response = await fetch(file, { cache: 'no-cache' });
  if (!response.ok) throw new Error(file + ': ' + response.status);
  return response;
}

get('colors.json').then((r) => r.json()).then((data) => {
  themes = data.themes;
  if (!themes[theme]) theme = 'default';
  buildPicker();
  applyLook();
  liquid = startLiquid($('liquid'), () => {
    const c = current();
    return { bg: c.background, c1: c.flow1, c2: c.flow2, strength: dark ? 0.8 : 0.7 };
  });
}).catch((error) => { console.error(error); $('palette').hidden = $('mode').hidden = true; });

get('index.md').then((r) => r.text()).then((markdown) => {
  const parsed = parseQuotes(markdown);
  if (parsed.title) document.title = $('title').textContent = parsed.title;
  quotes = parsed.quotes;
  if (!quotes.length) { $('quote').textContent = 'No quotes yet.'; return; }
  order = shuffled();
  featured = order[0];
  picks = order.slice(1, 7);
  render();
  revealOnScroll();
  if (!still.matches) animateWords(true).catch(() => {});
}).catch((error) => { console.error(error); $('quote').textContent = 'The quotes could not be loaded.'; });
