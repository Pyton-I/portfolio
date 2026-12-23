// Редактор: слева настоящий сайт во фрейме, справа свойства выбранного места.
// Элементы сайта помечены в разметке (mark() в src/lib/site.ts):
//   data-f поле проекта, data-s постоянная надпись, data-b блок, data-i картинка сетки, data-p обложка, data-empty пустое место; data-r роль текста.
// Каждая правка меняет JSON в памяти, попадает в историю и сразу пишется в файл.
import { toMarkdown } from './markdown.js';
import { css, tagRole, themeCss } from './style.js';

const $ = (s) => document.querySelector(s);
const frame = $('#frame'), panel = $('#panel');
const clone = (x) => structuredClone(x);
const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
const set = (o, p, v) => { const keys = p.split('.'), last = keys.pop(), at = keys.reduce((a, k) => a[k], o); if (v === undefined) delete at[last]; else at[last] = v; };
const cut = (p) => { const i = p.lastIndexOf('.'); return [p.slice(0, i), Number(p.slice(i + 1))]; }; // «blocks.3» -> ['blocks', 3]
const attrs = { b: 'data-b', i: 'data-i', f: 'data-f', s: 'data-s', p: 'data-p', empty: 'data-empty' };

let base = '/', docs = {}, saved = {}, media = {}, viewing = false, sel = null, win, doc;
const project = (slug) => docs[`projects/${slug}`];

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
let toastT;
function toast(text, ok) {
  const t = $('#toast');
  t.textContent = text; t.className = ok ? 'show ok' : 'show';
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, ok ? 3000 : 7000);
}
const status = (t) => { $('#status').textContent = t; };

/* ---------- данные, история, сохранение ---------- */
async function api(path, options = {}) {
  const r = await fetch(`/__edit/${path}`, { ...options, headers: { 'x-edit': '1', ...options.headers } }).catch(() => { throw new Error('Редактор остановлен. Запустите его снова и обновите эту страницу'); });
  const body = await r.json();
  if (!r.ok) throw Object.assign(new Error(body.error), { status: r.status });
  return body;
}
async function load() {
  const s = await api('state');
  base = s.base; media = s.media; saved = s.files;
  docs = Object.fromEntries(Object.entries(s.files).map(([k, v]) => [k, v.json]));
}

let undo = [], redo = [], dirty = new Set(), saving = Promise.resolve(), saveT;
/** changes: {файл: новый JSON или null}. tag склеивает подряд идущие правки одного места в один шаг отмены */
function commit(changes, { tag, refresh: again = true } = {}) {
  finishTyping();
  const last = undo.at(-1), now = Date.now();
  if (tag && last?.tag === tag && now - last.time < 1500) { Object.assign(last.after, changes); last.time = now; }
  else undo.push({ tag, time: now, before: Object.fromEntries(Object.keys(changes).map((f) => [f, docs[f] ?? null])), after: changes });
  redo = [];
  put(changes);
  if (again) return refresh();
  source = null;
}
function put(changes) {
  for (const [f, json] of Object.entries(changes)) { if (json) docs[f] = json; else delete docs[f]; dirty.add(f); }
  buttons(); status('Сохраняю…');
  clearTimeout(saveT); saveT = setTimeout(flush, 400);
}
const edit = (file, fn, options) => { const next = clone(docs[file]); fn(next); return commit({ [file]: next }, options); };

function flush() {
  clearTimeout(saveT);
  saving = saving.then(async () => {
    while (dirty.size) {
      const [file] = dirty; dirty.delete(file);
      const json = docs[file] ?? null, was = saved[file];
      if (!json && !was?.rev) continue;
      try {
        const { rev } = await api('save', { method: 'POST', body: JSON.stringify({ file, json, rev: was?.rev ?? '' }) });
        saved[file] = { json, rev };
      } catch (e) {
        toast(e.status === 409 ? 'Файл изменился в другом месте. Загружена свежая версия, повторите последнюю правку' : `Не сохранено: ${e.message}`);
        status('Не сохранено');
        if (e.status === 409) { dirty.clear(); undo = []; redo = []; await load(); } else if (e.status) {
          if (was?.json) docs[file] = was.json; else delete docs[file];
          undo.pop();
        } else { dirty.add(file); throw e; }
        buttons(); source = null; setTimeout(refresh);
        return;
      }
    }
    status('Сохранено');
  }).catch(() => {});
  return saving;
}
addEventListener('beforeunload', (e) => { finishTyping(); if (dirty.size) { flush(); e.preventDefault(); } });

async function step(from, to, side) {
  finishTyping();
  const s = from.pop();
  if (!s) return;
  s.tag = undefined; to.push(s);
  put(s[side]); source = null;
  const slug = doc.body.dataset.doc;
  if (slug && !project(slug)) { await flush(); open(''); } else await refresh();
}
const back = () => step(undo, redo, 'before'), forth = () => step(redo, undo, 'after');
function buttons() {
  $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
  const at = win ? win.location.pathname.slice(base.length) : '';
  const list = (name) => Object.keys(docs).filter((f) => f.startsWith('projects/') && docs[f].section === name).sort((a, b) => docs[a].order - docs[b].order)
    .map((f) => h('option', { value: `${f.slice(9)}/` }, docs[f].title));
  $('#pages').replaceChildren(
    h('optgroup', { label: 'Разделы' }, h('option', { value: '' }, docs.site.nav.graphic), h('option', { value: '3d-design/' }, docs.site.nav['3d']), h('option', { value: 'contact/' }, docs.site.nav.contact)),
    h('optgroup', { label: `Проекты: ${docs.site.nav.graphic}` }, list('graphic')), h('optgroup', { label: `Проекты: ${docs.site.nav['3d']}` }, list('3d')));
  $('#pages').value = at;
}

/* ---------- страница во фрейме ---------- */
let source = null; // разметка, по которой страница показана сейчас; null - на странице есть правки поверх неё
/** Адрес нового проекта сервер узнаёт не мгновенно, поэтому несколько попыток */
async function open(path) {
  sel = null;
  const href = base + path;
  for (let i = 0; i < 20 && !(await fetch(href)).ok; i++) await new Promise((r) => setTimeout(r, 250));
  frame.src = href;
}
async function refresh() {
  await flush();
  if (!doc) return;
  const r = await fetch(win.location.href, { cache: 'no-store' }), text = await r.text();
  if (!r.ok) return toast('Страница не собралась. Отмените последнюю правку (Ctrl+Z)');
  const next = new DOMParser().parseFromString(text, 'text/html');
  // обложки и 3D живут скриптами страницы, там честная перезагрузка; в проектах меняется только содержимое
  if (!doc.body.dataset.doc || next.querySelector('.cel, model-viewer')) {
    const y = win.scrollY, x = doc.querySelector('.covers')?.scrollLeft;
    await new Promise((done) => { frame.addEventListener('load', done, { once: true }); win.location.reload(); });
    win.scrollTo({ top: y, behavior: 'instant' });
    if (x !== undefined) doc.querySelector('.covers')?.scrollTo({ left: x, behavior: 'instant' });
    return;
  }
  const y = win.scrollY, old = doc.querySelector('.masthead'), fresh = next.querySelector('.masthead');
  if (!source || source.querySelector('.masthead')?.outerHTML !== fresh?.outerHTML) { old?.remove(); if (fresh) doc.body.prepend(doc.importNode(fresh, true)); }
  for (const s of ['.site-header', '#theme', 'footer']) if (!source || source.querySelector(s).outerHTML !== next.querySelector(s).outerHTML) doc.querySelector(s).replaceWith(doc.importNode(next.querySelector(s), true));
  // начало страницы, которое не изменилось, не трогаем: картинки не мигают
  const main = doc.querySelector('main'), now = [...next.querySelector('main').children], was = source ? [...source.querySelector('main').children] : [];
  let same = 0;
  while (same < was.length && same < now.length && same < main.children.length && was[same].outerHTML === now[same].outerHTML) same++;
  while (main.children.length > same) main.lastElementChild.remove();
  main.append(...now.slice(same).map((el) => doc.importNode(el, true)));
  source = next;
  win.scrollTo({ top: y, behavior: 'instant' });
  buttons(); select(sel);
}

const LOOK = `
  .editing #udo { display: none } .editing [data-f], .editing [data-s], .editing .block.text { cursor: text; outline: none }
  .editing [data-f]:empty { min-height: 1.4em } .editing [data-f]:empty::before { content: attr(data-hint); opacity: .35 }
  .editing .cover, .editing a { -webkit-user-drag: none }
  .editing .block.text { min-height: 24px } .editing .show2 .hover { visibility: visible }
  .editing [data-empty] { display: grid; place-items: center; min-height: 160px; border: 1px dashed #666; border-radius: 8px; color: #999; font-size: 16px; cursor: pointer }
  .editing [data-empty]::before { content: 'Пусто. Нажмите, чтобы добавить блок' }`;
const HINT = { subtitle: 'Подзаголовок', intro: 'Вступление', coverText: 'Подпись', mastheadText: 'Текст на первом экране', title: 'Название', caption: 'Подпись' };

frame.addEventListener('load', () => {
  win = frame.contentWindow; doc = frame.contentDocument; source = null;
  if (!win.location.pathname.startsWith(base)) return;
  doc.head.append(h('style', {}, LOOK));
  doc.documentElement.classList.toggle('editing', !viewing);
  const on = (type, fn) => win.addEventListener(type, (e) => { if (!viewing && !e.composedPath().includes(ui.host)) fn(e); }, { capture: true });
  const own = (e) => e.target.closest?.('.strip > button, .burger'); // стрелки ленты и меню работают как на сайте
  on('pointerdown', (e) => {
    if (own(e)) return;
    e.stopImmediatePropagation();
    if (e.button !== 0) return;
    const el = e.target.closest?.(`[${Object.values(attrs).join('],[')}],.masthead,.site-header,.page-header`);
    const next = el && describe(el, e.target);
    if (!sameSel(next, sel)) finishTyping();
    select(next, true);
  });
  on('click', (e) => { if (!own(e)) { e.preventDefault(); e.stopImmediatePropagation(); } });
  on('dblclick', (e) => { const c = e.target.closest?.('[data-p]'); if (c && !e.target.closest('[data-f]')) open(`${c.dataset.p}/`); });
  on('submit', (e) => e.preventDefault());
  on('dragstart', (e) => e.preventDefault());
  on('dragover', (e) => { e.preventDefault(); });
  on('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) dropFiles(e.target, [...e.dataTransfer.files]); });
  on('paste', (e) => { e.preventDefault(); const t = e.clipboardData.getData('text/plain'); if (typing) doc.execCommand('insertText', false, typing.block ? t : t.replace(/\s+/g, ' ')); });
  on('input', typed);
  on('keydown', keys);
  doc.addEventListener('selectionchange', () => { if (!viewing && typing) { remember(); caretMoved(); } });
  doc.execCommand('defaultParagraphSeparator', false, 'p');
  ui.mount(); buttons(); select(sel);
});

function keys(e) {
  const k = e.code, ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === 'KeyZ') { e.preventDefault(); return e.shiftKey ? forth() : back(); }
  if (ctrl && k === 'KeyY') { e.preventDefault(); return forth(); }
  if (ctrl && k === 'KeyS') { e.preventDefault(); finishTyping(); return flush(); }
  if (k === 'Escape') { finishTyping(); return select(null); }
  const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (k === 'Delete' && !typing && !inField && sel && (sel.kind === 'b' || sel.kind === 'i')) { e.preventDefault(); return remove(); }
  if (typing && !typing.block && k === 'Enter') { e.preventDefault(); finishTyping(); }
}
addEventListener('keydown', (e) => {
  const text = /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type === 'text');
  if (!viewing && !document.querySelector('dialog') && !(text && !/^(KeyS|Escape)$/.test(e.code))) keys(e);
});

/* ---------- выбор ---------- */
// sel: { kind, path, slug, tag } - что выбрано; сам элемент ищется заново, потому что страница перерисовывается
function describe(el, target) {
  const kind = Object.keys(attrs).find((k) => el.hasAttribute(attrs[k]));
  if (!kind) return { kind: el.className.split(' ')[0] };
  const out = { kind, path: el.getAttribute(attrs[kind]), slug: el.closest('[data-p]')?.dataset.p ?? doc.body.dataset.doc };
  if (kind === 'b' && el.matches('.text')) { let t = target; while (t.parentElement && t.parentElement !== el && t !== el) t = t.parentElement; out.tag = t === el ? tagRole(el.firstElementChild?.tagName ?? 'p') : tagRole(t.tagName); }
  return out;
}
const sameSel = (a, b) => !!a && !!b && a.kind === b.kind && a.path === b.path && a.slug === b.slug;
function find(s = sel) {
  if (!s || !doc) return null;
  if (!attrs[s.kind]) return doc.querySelector(`.${s.kind}`);
  const own = `[${attrs[s.kind]}="${CSS.escape(s.path)}"]`;
  return doc.querySelector(s.kind === 'f' && !doc.body.dataset.doc ? `[data-p="${s.slug}"] ${own}` : own);
}
const file = (s = sel) => `projects/${s.slug}`;
const block = (s = sel) => get(docs[file(s)], s.path);
/** Блок, к которому относится выбранное: для картинки сетки и подписи это сам блок */
const owner = (s) => s.path.replace(/\.(images\.\d+(\.caption)?|caption)$/, '');

function select(next, byHand) {
  const el = find(next);
  sel = el ? next : null;
  if (el?.dataset.r && !el.textContent) el.dataset.hint = HINT[el.dataset.r] ?? 'Текст';
  const text = el && (el.matches('[data-f], [data-s]') || el.matches('.block.text'));
  if (typing && typing.el !== el) stopTyping();
  if (text && byHand && !typing) { el.contentEditable = el.matches('.text') ? 'true' : 'plaintext-only'; typing = { el, sel: next, block: el.matches('.text'), start: el.innerHTML }; range = null; scope = 'one'; }
  render();
}

/* ---------- набор текста прямо на странице ---------- */
let typing = null, typeT, range = null, scope = 'one';
function stopTyping() { const t = typing; typing = null; if (t) { t.el.removeAttribute('contenteditable'); range = null; } }
function typed() { if (!typing) return; typing.changed = true; clearTimeout(typeT); typeT = setTimeout(finishTyping, 500); status('Сохраняю…'); }
function finishTyping() {
  clearTimeout(typeT);
  if (!typing?.changed) return;
  typing.changed = false; // раньше commit: он снова зовёт эту функцию
  const { el, sel: s, block: rich } = typing, options = { refresh: false, tag: `text:${s.slug}:${s.kind}:${s.path}` };
  if (rich) edit(file(s), (p) => { get(p, s.path).text = toMarkdown(el); }, options);
  else {
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    if (s.kind === 's') edit('site', (t) => set(t, s.path, text), options);
    else edit(file(s), (p) => set(p, s.path, text || (s.path === 'intro' || s.path.endsWith('caption') ? undefined : '')), options);
  }
}
const remember = () => {
  const g = doc.getSelection();
  range = g.rangeCount && typing.el.contains(g.anchorNode) && !g.isCollapsed ? g.getRangeAt(0).cloneRange() : null;
};
let caretT;
function caretMoved() {
  clearTimeout(caretT);
  caretT = setTimeout(() => {
    if (!typing) return;
    const was = scope, tag = sel.tag;
    scope = range && typing.block ? 'words' : was === 'words' ? 'one' : was;
    if (typing.block) { let n = doc.getSelection().anchorNode; while (n && n.parentElement !== typing.el && n !== typing.el) n = n.parentElement; if (n?.nodeType === 1 && n !== typing.el) sel.tag = tagRole(n.tagName); }
    if (scope !== was || tag !== sel.tag || scope === 'words') render();
  }, 120);
}
/** Кусочки текста внутри выделения, каждый отдельным узлом */
function pieces() {
  const r = range, walk = doc.createTreeWalker(typing.el, 4), out = [];
  while (walk.nextNode()) if (r.intersectsNode(walk.currentNode)) out.push(walk.currentNode);
  const { startContainer: a, startOffset: x, endContainer: b, endOffset: y } = r;
  return out.map((n) => {
    const end = n === b ? y : n.length, start = n === a ? x : 0;
    if (end <= start || !n.data.slice(start, end).trim()) return null;
    if (end < n.length) n.splitText(end);
    return start ? n.splitText(start) : n;
  }).filter(Boolean);
}
function paintWords(patch) {
  const list = pieces();
  if (!list.length) return;
  for (const n of list) {
    let span = n.parentElement;
    if (span.tagName !== 'SPAN' || span.childNodes.length > 1) { span = doc.createElement('span'); n.replaceWith(span); span.append(n); }
    if (patch.color) span.style.color = patch.color;
    if (patch.weight) span.style.fontWeight = patch.weight;
    if (patch.font) span.style.fontFamily = `'${patch.font}',Site,Arial,sans-serif`;
    if (patch.size) {
      // доля от размера абзаца, чтобы на телефоне слово уменьшалось вместе с ним
      const box = span.parentElement, k = kOf(box);
      span.style.fontSize = `${+(patch.size * k / parseFloat(win.getComputedStyle(box).fontSize)).toFixed(3)}em`;
      span.style.lineHeight = '1.2';
    }
  }
  const r = doc.createRange(), g = doc.getSelection();
  r.setStart(list[0], 0); r.setEnd(list.at(-1), list.at(-1).length);
  g.removeAllRanges(); g.addRange(r); range = r.cloneRange();
  typing.changed = true; finishTyping();
}

/* ---------- оформление ---------- */
const kOf = (el) => parseFloat(win.getComputedStyle(el).getPropertyValue('--k')) || 1;
/** Где хранится оформление выбранного текста и какие элементы его показывают */
function target() {
  const el = find(), s = sel;
  if (s.kind === 's') return { role: el.dataset.r, els: [el] };
  if (s.kind === 'f') { const o = owner(s); return o === s.path ? { role: el.dataset.r, els: [el], at: 'styles' } : { role: 'caption', els: [...doc.querySelector(`[data-b="${o}"]`).querySelectorAll('[data-r=caption]')], at: `${o}.styles` }; }
  if (el.matches('.links')) return { role: 'button', els: [...el.querySelectorAll('a:not(.round), span')], at: `${s.path}.styles` };
  const role = s.tag ?? 'p';
  return { role, els: [...el.children].filter((c) => tagRole(c.tagName) === role), at: `${s.path}.styles` };
}
function paint(patch) {
  if (scope === 'words' && range && !('line' in patch || 'align' in patch || 'top' in patch || 'bottom' in patch)) return paintWords(patch);
  finishTyping();
  const t = target(), all = scope === 'all' || !t.at, changes = {}, first = t.els[0];
  const put = (o) => { for (const [k, v] of Object.entries(patch)) if (v === undefined) delete o[k]; else o[k] = v; };
  // межстрочный интервал был в пикселях: без него крупный текст налез бы сам на себя
  if (patch.size && first) { const cs = win.getComputedStyle(first); patch = { line: +(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(3) || 1.3, ...patch }; }
  if (all) { const next = clone(docs.theme); put(next.roles[t.role] ??= {}); if (!Object.keys(next.roles[t.role]).length) delete next.roles[t.role]; changes.theme = next; }
  if (t.at) {
    const next = clone(docs[file()]), styles = get(next, t.at) ?? {}, own = styles[t.role] ?? {};
    // своё оформление элемента сильнее общего: при правке «на всём сайте» его убираем
    if (all) for (const k of Object.keys(patch)) delete own[k]; else put(own);
    if (Object.keys(own).length) styles[t.role] = own; else delete styles[t.role];
    set(next, t.at, Object.keys(styles).length ? styles : undefined);
    if (!all || JSON.stringify(next) !== JSON.stringify(docs[file()])) changes[file()] = next;
    for (const el of t.els) el.style.cssText = css(own);
  }
  commit(changes, { refresh: false, tag: `style:${scope}:${sel.slug}:${sel.path}:${t.role}:${Object.keys(patch).at(-1)}` });
  doc.getElementById('theme').textContent = themeCss(docs.theme, base);
}
function resetLook() {
  if (scope === 'words' && range) { doc.getSelection().removeAllRanges(); doc.getSelection().addRange(range); doc.execCommand('removeFormat'); typing.changed = true; finishTyping(); return render(); }
  const none = Object.fromEntries(['font', 'size', 'line', 'color', 'weight', 'align', 'top', 'bottom'].map((k) => [k, undefined]));
  paint(none); render();
}
function layout(key, value) {
  edit('theme', (t) => { t.layout[key] = value; }, { refresh: false, tag: `layout:${key}` });
  doc.getElementById('theme').textContent = themeCss(docs.theme, base);
}

/* ---------- блоки ---------- */
/** Путь списка и номер, куда вставлять новое: под выбранным блоком, иначе в конец страницы */
function place() {
  if (sel?.kind === 'empty') return [sel.path, 0];
  if (sel && (sel.kind === 'b' || sel.kind === 'i' || (sel.kind === 'f' && sel.path.startsWith('blocks')))) { const [list, n] = cut(owner(sel)); return [list, n + 1]; }
  if (sel) return ['blocks', 0];
  return ['blocks', project(doc.body.dataset.doc).blocks.length];
}
async function insert(blocks, [list, n] = place()) {
  if (!blocks.length) return;
  const slug = doc.body.dataset.doc;
  const next = { kind: 'b', path: `${list}.${n}`, slug };
  if (blocks[0].type === 'text') next.tag = blocks[0].text.startsWith('##') ? 'h2' : 'p';
  finishTyping(); sel = next;
  await edit(`projects/${slug}`, (p) => get(p, list).splice(n, 0, ...blocks));
  find()?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
async function remove() {
  const s = sel, [list, n] = cut(s.path);
  finishTyping(); sel = null;
  await edit(file(s), (p) => {
    get(p, list).splice(n, 1);
    if (s.kind === 'i' && !get(p, list).length) { const [l, i] = cut(owner(s)); get(p, l).splice(i, 1); } // последняя картинка: сетка больше не нужна
  });
}
function move(d) {
  const s = sel, [list, n] = cut(s.path);
  if (n + d < 0 || n + d >= get(docs[file(s)], list).length) return;
  finishTyping(); sel = { ...s, path: `${list}.${n + d}` };
  return edit(file(s), (p) => { const a = get(p, list); [a[n], a[n + d]] = [a[n + d], a[n]]; });
}
function duplicate() { finishTyping(); return insert([clone(block())]); }
const pick = (accept, multiple) => new Promise((done) => {
  const i = h('input', { type: 'file', accept, multiple, onchange: () => done([...i.files]), oncancel: () => done([]) });
  i.click();
});
const IMAGES = '.jpg,.jpeg,.png,.webp,.gif', VIDEOS = '.mp4,.mov,.webm', FONTS = '.woff2,.woff,.ttf,.otf';
async function upload(files, kind, slug) {
  const out = [];
  for (const [n, f] of files.entries()) {
    status(`Готовлю файл ${n + 1} из ${files.length}…`);
    try {
      const r = await api(`upload?kind=${kind}&project=${slug}`, { method: 'POST', body: f, headers: { 'x-name': encodeURIComponent(f.name) } });
      if (r.entry) media[r.id] = r.entry;
      out.push(r);
    } catch (e) { toast(e.message); }
  }
  status(out.length ? 'Готово' : '');
  return out;
}
const isVideo = (id) => !!(media[media[id]?.sameAs] ?? media[id])?.video;
const asBlock = (id) => isVideo(id) ? { type: 'video', src: id, autoplay: false, space: 32 } : { type: 'image', src: id, space: 32 };
async function addMedia(files, grid, at = place()) {
  const slug = doc.body.dataset.doc, done = await upload(files, 'media', slug), pics = done.filter((r) => !isVideo(r.id));
  if (grid && pics.length) return insert([{ type: 'grid', columns: Math.min(3, pics.length), gap: 8, images: pics.map((r) => ({ src: r.id })), space: 32 }], at);
  return insert(done.map((r) => asBlock(r.id)), at);
}
async function dropFiles(el, files) {
  const slug = doc.body.dataset.doc;
  if (!slug) return toast('Картинки можно бросать на страницу проекта. Обложку меняют в панели справа');
  const b = el.closest('[data-b], [data-empty]');
  sel = b ? describe(b, b) : null;
  return addMedia(files, false);
}
const KINDS = () => [
  ['Текст', () => insert([{ type: 'text', text: 'New text', space: 32 }])],
  ['Заголовок', () => insert([{ type: 'text', text: '## New heading', space: 16 }])],
  ['Картинка', async () => { const at = place(); addMedia(await pick(IMAGES, true), false, at); }],
  ['Сетка картинок', async () => { const at = place(); addMedia(await pick(IMAGES, true), true, at); }],
  ['Видео', async () => { const at = place(); addMedia(await pick(VIDEOS, true), false, at); }],
  ['Кнопка', () => insert([{ type: 'links', items: [{ label: 'Button', url: 'https://example.com' }], space: 32 }])],
  !place()[0].includes('columns') && ['Две колонки', () => insert([{ type: 'columns', gap: 24, columns: [{ width: 1, blocks: [] }, { width: 1, blocks: [] }], space: 32 }])],
].filter(Boolean);

/* ---------- рамка, кнопки у блока и ручка отступа ---------- */
const ui = {
  mount() {
    this.host = doc.createElement('div');
    this.host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
    const root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .box { position: absolute; border: 2px solid #ffb020; border-radius: 3px } .over { border: 1px dashed #ffb02099 }
      .bar, .menu { position: absolute; display: flex; gap: 2px; padding: 3px; border-radius: 8px; background: #26272a; box-shadow: 0 2px 10px #0008; pointer-events: auto }
      button { height: 30px; min-width: 30px; padding: 0 8px; border: 0; border-radius: 6px; background: none; color: #eee; font: 14px/1 system-ui, sans-serif; cursor: pointer }
      button:hover { background: #44464b } .menu { flex-direction: column } .menu button { text-align: left }
      .gap { position: absolute; display: grid; place-items: center; background: #ffb02022; pointer-events: none; color: #ffcf7a; font: 12px/1 system-ui, sans-serif }
      .grip { position: absolute; width: 64px; height: 12px; margin: -6px 0 0 -32px; border-radius: 6px; background: #ffb020; cursor: ns-resize; pointer-events: auto; touch-action: none }
      [hidden] { display: none }
    </style><div class="box over" hidden></div><div class="gap" hidden></div><div class="box" hidden></div><div class="grip" title="Потяните, чтобы изменить отступ" hidden></div><div class="bar" hidden></div><div class="menu" hidden></div>`;
    [this.over, this.gap, this.box, this.grip, this.bar, this.menu] = root.querySelectorAll('div');
    doc.documentElement.append(this.host);
    win.addEventListener('pointermove', (e) => { this.hover = viewing ? null : e.target.closest?.('[data-b],[data-i],[data-f],[data-s],[data-p],[data-empty]'); }, { passive: true });
    this.grip.addEventListener('pointerdown', (e) => this.pull(e));
    const tick = () => { if (win !== frame.contentWindow || !this.host.isConnected) return; this.draw(); win.requestAnimationFrame(tick); };
    tick();
  },
  pull(e) {
    e.preventDefault();
    const s = sel, el = find(), from = block(s).space ?? 32, y = e.clientY, grip = this.grip;
    let space = from;
    grip.setPointerCapture(e.pointerId);
    const moveTo = (m) => { space = Math.max(0, Math.min(600, Math.round(from + m.clientY - y))); el.style.marginBottom = `${space}px`; this.live = space; };
    grip.addEventListener('pointermove', moveTo);
    grip.addEventListener('lostpointercapture', () => {
      grip.removeEventListener('pointermove', moveTo); this.live = undefined;
      if (space !== from) edit(file(s), (p) => { get(p, s.path).space = space; }, { refresh: false });
      render();
    }, { once: true });
  },
  draw() {
    const put = (el, r, pad = 0) => { el.hidden = !r; if (r) el.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`; };
    const el = viewing ? null : find(), r = el?.getBoundingClientRect(), o = this.hover?.isConnected && this.hover !== el && !viewing ? this.hover.getBoundingClientRect() : null;
    put(this.box, r, 3); put(this.over, o, 1);
    const isBlock = r && sel.kind === 'b', movable = isBlock || (r && sel.kind === 'i');
    const space = isBlock ? this.live ?? block()?.space ?? 32 : 0;
    put(this.gap, isBlock && { left: r.left, top: r.bottom, width: r.width, height: space });
    this.gap.textContent = space >= 14 ? `${space} px` : '';
    this.grip.hidden = !isBlock;
    if (isBlock) { this.grip.style.left = `${r.left + r.width / 2}px`; this.grip.style.top = `${r.bottom + space + 4}px`; }
    this.bar.hidden = !movable;
    if (movable) {
      const b = this.bar.getBoundingClientRect();
      this.bar.style.left = `${Math.max(4, Math.min(win.innerWidth - b.width - 4, r.right - b.width))}px`;
      this.bar.style.top = `${Math.max(4, Math.min(win.innerHeight - 44, r.top - 44))}px`;
      if (!this.menu.hidden) { this.menu.style.left = `${Math.min(parseFloat(this.bar.style.left), win.innerWidth - 170)}px`; this.menu.style.top = `${Math.min(parseFloat(this.bar.style.top) + 40, win.innerHeight - this.menu.offsetHeight - 4)}px`; }
    }
  },
  tools() {
    if (!this.bar) return;
    this.menu.hidden = true;
    if (sel?.kind !== 'b' && sel?.kind !== 'i') return;
    const pic = sel.kind === 'i', b = (label, title, fn) => h('button', { title, 'aria-label': title, onclick: fn }, label);
    this.bar.replaceChildren(...[
      b(pic ? '←' : '↑', pic ? 'Левее' : 'Выше', () => move(-1)), b(pic ? '→' : '↓', pic ? 'Правее' : 'Ниже', () => move(1)),
      !pic && b('⧉', 'Дублировать', duplicate), b('✕', 'Удалить (Delete)', remove),
      !pic && b('+ Добавить', 'Добавить блок ниже', () => { this.menu.replaceChildren(...KINDS().map(([t, fn]) => h('button', { onclick: () => { this.menu.hidden = true; fn(); } }, t))); this.menu.hidden = !this.menu.hidden; }),
    ].filter(Boolean));
  },
};

/* ---------- панель ---------- */
const row = (label, ...kids) => h('div', { className: 'row' }, h('label', {}, label), ...kids);
function number(label, value, { min = 0, max = 100, step: by = 1 }, fn) {
  const v = +Number(value).toFixed(2);
  const slide = h('input', { type: 'range', min, max: Math.max(max, v), step: by, value: v, 'aria-label': label });
  const box = h('input', { type: 'number', min, step: by, value: v, 'aria-label': label });
  slide.addEventListener('input', () => { box.value = slide.value; fn(+slide.value); });
  box.addEventListener('input', () => { const n = parseFloat(box.value); if (n >= min) { slide.value = n; fn(n); } });
  return row(label, h('div', { className: 'num' }, slide, box));
}
const choose = (label, value, options, fn) => row(label, h('select', { 'aria-label': label, onchange: (e) => fn(e.target.value) }, options.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t))));
const field = (label, value, fn, area) => row(label, h(area ? 'textarea' : 'input', { type: area ? undefined : 'text', value: value ?? '', 'aria-label': label, oninput: (e) => fn(e.target.value) }));
const btn = (t, fn, className = '') => h('button', { className, onclick: fn }, t);
const check = (label, on, fn) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => fn(e.target.checked) }), label);
const note = (t) => h('p', { className: 'note' }, t);
const adds = (title = 'Добавить ниже') => [h('h3', {}, title), h('div', { className: 'adds' }, KINDS().map(([t, fn]) => btn(t, fn)))];
const hex = (c) => { const m = c.match(/[\d.]+/g) ?? [0, 0, 0]; return `#${m.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`; };
const SYSTEM = ['Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Courier New'];

function textPanel() {
  const t = target(), words = scope === 'words' && range;
  let el = t.els[0] ?? find();
  if (words) { const n = range.startContainer; el = n.nodeType === 3 ? n.parentElement : n; }
  const cs = win.getComputedStyle(el), k = kOf(el), size = parseFloat(cs.fontSize), own = scope === 'all' || !t.at ? docs.theme.roles[t.role] : get(docs[file()], t.at)?.[t.role];
  const color = hex(cs.color), text = h('input', { type: 'text', value: color, 'aria-label': 'Код цвета' }), swatch = h('input', { type: 'color', value: color, 'aria-label': 'Цвет' });
  swatch.addEventListener('input', () => { text.value = swatch.value; paint({ color: swatch.value }); });
  text.addEventListener('input', () => { if (/^#?[0-9a-f]{6}$/i.test(text.value)) { const c = `#${text.value.replace('#', '')}`; swatch.value = c; paint({ color: c }); } });
  const fonts = [['', 'Шрифт сайта'], ...docs.theme.fonts.map((f) => [f.name, f.name]), ...SYSTEM.map((f) => [f, f]), ['+', 'Загрузить свой…']];
  const face = cs.fontFamily.split(',')[0].replace(/["']/g, '');
  const setFont = async (v) => {
    if (v !== '+') return paint({ font: v || (words || (scope === 'one' && docs.theme.roles[t.role]?.font) ? 'Site' : undefined) });
    const keep = { range, scope }, [f] = await pick(FONTS), [r] = f ? await upload([f], 'font', '') : [];
    if (!r) return render();
    if (!docs.theme.fonts.some((x) => x.name === r.name)) await edit('theme', (d) => { d.fonts.push(r); }, { refresh: false });
    doc.getElementById('theme').textContent = themeCss(docs.theme, base);
    ({ range, scope } = keep); paint({ font: r.name }); render();
  };
  const seg = (v, label) => btn(label, () => { scope = v; render(); }, scope === v ? 'on' : '');
  const cmd = (label, title, name, value) => h('button', { title, onmousedown: (e) => e.preventDefault(), onclick: () => { frame.contentWindow.focus(); if (range) { doc.getSelection().removeAllRanges(); doc.getSelection().addRange(range); } doc.execCommand(name, false, value); typing.changed = true; finishTyping(); caretMoved(); setTimeout(render, 150); } }, label);
  const gaps = !['button', 'caption', 'label', 'submit', 'footer'].includes(t.role), pad = (side) => (parseFloat(cs[`padding${side}`]) + Math.max(0, parseFloat(cs[`margin${side}`]))) / k;
  return [
    t.at && h('div', { className: 'seg' }, typing?.block && range && seg('words', 'Выделенное'), seg('one', 'Только здесь'), seg('all', 'На всём сайте')),
    !t.at && note('Эта надпись одна на весь сайт, оформление меняется на всех страницах.'),
    typing?.block && h('div', { className: 'btns' }, cmd('Ж', 'Жирный', 'bold'), cmd('К', 'Курсив', 'italic'),
      h('button', { title: 'Ссылка на выделенных словах', onmousedown: (e) => e.preventDefault(), onclick: () => linkDialog() }, 'Ссылка'),
      cmd('Заголовок', 'Крупный заголовок', 'formatBlock', 'h2'), cmd('Подзаголовок', 'Заголовок поменьше', 'formatBlock', 'h3'), cmd('Абзац', 'Обычный текст', 'formatBlock', 'p')),
    choose('Шрифт', fonts.some(([v]) => v === face) ? face : '', fonts, setFont),
    number('Размер', size / k, { min: 6, max: 160 }, (v) => v <= 300 && paint({ size: v })),
    h('div', { className: 'row' }, h('label', {}, 'Цвет'), h('div', { className: 'color' }, swatch, text)),
    !words && number('Между строк', (parseFloat(cs.lineHeight) || size * 1.3) / size, { min: .2, max: 3, step: .05 }, (v) => v <= 5 && paint({ line: v })),
    choose('Жирность', cs.fontWeight, [[300, 'Тонкий'], [400, 'Обычный'], [500, 'Средний'], [600, 'Полужирный'], [700, 'Жирный'], [900, 'Очень жирный']], (v) => paint({ weight: +v })),
    !words && choose('Выравнивание', { start: 'left', end: 'right' }[cs.textAlign] ?? cs.textAlign, [['left', 'Слева'], ['center', 'По центру'], ['right', 'Справа'], ['justify', 'По ширине']], (v) => paint({ align: v })),
    !words && gaps && number('Отступ сверху', pad('Top'), { max: 200 }, (v) => v <= 1000 && paint({ top: v })),
    !words && gaps && number('Отступ снизу', pad('Bottom'), { max: 200 }, (v) => v <= 1000 && paint({ bottom: v })),
    (words || own) && h('div', { className: 'btns' }, btn('Сбросить оформление', resetLook)),
    k !== 1 && note('Размеры указаны для большого экрана. На этой ширине они уменьшены автоматически.'),
  ];
}
function linkDialog() {
  if (!range) return toast('Сначала выделите слова, которые станут ссылкой');
  const keep = range, a = (keep.startContainer.nodeType === 3 ? keep.startContainer.parentElement : keep.startContainer).closest('a'), input = h('input', { type: 'text', value: a?.getAttribute('href') ?? 'https://', 'aria-label': 'Адрес ссылки' });
  const apply = (name, value) => { d.close(); win.focus(); const g = doc.getSelection(); g.removeAllRanges(); g.addRange(keep); doc.execCommand(name, false, value); typing.changed = true; finishTyping(); render(); };
  const d = dialog('Ссылка', [input], [a && btn('Убрать ссылку', () => apply('unlink')), btn('Готово', () => (/^(https?:\/\/|mailto:)\S+/.test(input.value) ? apply('createLink', input.value) : toast('Адрес должен начинаться с https://')), 'main')]);
}

const patch = (fn, tag, again = false) => edit(file(), (p) => fn(get(p, owner(sel))), { refresh: again, tag: `${tag}:${sel.slug}:${sel.path}` });
let laterT;
/** Поля панели: страница перерисовывается, когда печатать перестали */
const later = (fn, tag) => { patch(fn, tag); clearTimeout(laterT); laterT = setTimeout(refresh, 600); };
const spacing = (b) => number('Отступ снизу', b.space ?? 32, { max: 200 }, (v) => { patch((x) => { x.space = v; }, 'space'); const el = doc.querySelector(`[data-b="${owner(sel)}"]`); if (el) el.style.marginBottom = `${v}px`; });
async function replaceSrc(accept) { const s = sel, [f] = await pick(accept), [r] = f ? await upload([f], 'media', s.slug) : []; if (r) edit(file(s), (p) => { get(p, s.path).src = r.id; }); }

function blockPanel() {
  const b = block();
  if (b.type === 'text') return ['Текст', textPanel(), h('h3', {}, 'Весь блок'), spacing(b)];
  if (b.type === 'image') return ['Картинка', btn('Заменить картинку', () => replaceSrc(IMAGES)), number('Ширина, %', b.width ?? 100, { min: 10, max: 100 }, (v) => later((x) => { if (v >= 100) delete x.width; else x.width = Math.round(v); }, 'width')), spacing(b), captions()];
  if (b.type === 'video') return ['Видео', btn('Заменить видео', () => replaceSrc(VIDEOS)), check('Играть сразу, без звука, по кругу', b.autoplay, (v) => patch((x) => { x.autoplay = v; }, 'autoplay', true)), spacing(b), captions()];
  if (b.type === 'grid') return ['Сетка картинок', number('В ряд', b.columns ?? 2, { min: 1, max: 8 }, (v) => later((x) => { x.columns = Math.min(8, Math.round(v)); }, 'columns')), number('Между картинками', b.gap ?? 8, { max: 100 }, (v) => { patch((x) => { x.gap = v; }, 'gap'); find().style.setProperty('--gap', `${v}px`); }), spacing(b),
    h('div', { className: 'btns' }, btn('Добавить картинки', async () => { const s = sel, done = (await upload(await pick(IMAGES, true), 'media', s.slug)).filter((r) => !isVideo(r.id)); if (done.length) edit(file(s), (p) => { get(p, s.path).images.push(...done.map((r) => ({ src: r.id }))); }); })), note('Нажмите на отдельную картинку, чтобы заменить, передвинуть или удалить её.')];
  if (b.type === 'columns') return ['Колонки', number('Между колонками', b.gap ?? 8, { max: 200 }, (v) => { patch((x) => { x.gap = v; }, 'gap'); find().style.setProperty('--gap', `${v}px`); }),
    b.columns.length === 2 && number('Ширина левой, %', b.columns[0].width / (b.columns[0].width + b.columns[1].width) * 100, { min: 10, max: 90 }, (v) => later((x) => { v = Math.min(90, v); x.columns[0].width = v; x.columns[1].width = 100 - v; }, 'share')), spacing(b), note('Содержимое колонок выбирается щелчком по нему. На телефоне колонки встают друг под друга.')];
  if (b.type === 'links') return ['Кнопки', spacing(b), b.items.map((l, i) => h('div', { className: 'item' },
    h('input', { type: 'text', value: l.label, placeholder: 'Надпись', 'aria-label': 'Надпись', oninput: (e) => later((x) => { x.items[i].label = e.target.value; }, `label${i}`) }),
    h('input', { type: 'text', value: l.url ?? '', placeholder: 'https://', 'aria-label': 'Ссылка', onchange: (e) => { const v = e.target.value.trim(); if (v && !/^(https?:\/\/|mailto:)\S+$/.test(v)) return toast('Адрес должен начинаться с https://'); patch((x) => { if (v) x.items[i].url = v; else delete x.items[i].url; }, `url${i}`, true); } }),
    btn('Удалить кнопку', () => (b.items.length > 1 ? patch((x) => { x.items.splice(i, 1); }, '', true) : remove()), 'danger'))),
  h('div', { className: 'btns' }, btn('+ Ещё кнопка', () => patch((x) => { x.items.push({ label: 'Button', url: 'https://example.com' }); }, '', true))), h('h3', {}, 'Надпись на кнопках'), textPanel()];
  return ['3D-модель', spacing(b), note('Саму модель здесь поменять нельзя, она готовится отдельно.'), captions()];
}
/** Подпись и описание картинки или блока */
function captions() {
  const s = sel, b = block(), put = (key) => (v) => { edit(file(s), (p) => { const o = get(p, s.path); if (v.trim()) o[key] = v; else delete o[key]; }, { refresh: false, tag: `${key}:${s.path}` }); clearTimeout(laterT); laterT = setTimeout(refresh, 600); };
  return [field('Подпись', b.caption, put('caption')), b.type !== 'video' && field('Описание', b.alt, put('alt')), b.type !== 'video' && note('Описание не видно на странице: его читают поисковики и программы для незрячих.')];
}
async function replaceCover(slug, kind, f) {
  f ??= (await pick(IMAGES))[0];
  const [r] = f ? await upload([f], kind, slug) : [];
  if (r) edit(`projects/${slug}`, (p) => { p[kind === 'cover' ? 'cover' : 'coverHover'] = r.id; });
}
const small = (id) => { const m = media[media[id]?.sameAs] ?? media[id]; return m?.files ? `url("${base}${m.files[0][1]}")` : ''; };
function drop(label, background, fn) {
  const el = h('button', { className: 'drop', type: 'button', onclick: async () => { const [f] = await pick(IMAGES); if (f) fn(f, el); }, ondragover: (e) => { e.preventDefault(); el.classList.add('over'); }, ondragleave: () => el.classList.remove('over'), ondrop: (e) => { e.preventDefault(); el.classList.remove('over'); if (e.dataTransfer.files[0]) fn(e.dataTransfer.files[0], el); } }, background ? '' : 'Выберите или перетащите картинку');
  el.style.backgroundImage = background; el.setAttribute('aria-label', label);
  return h('div', {}, h('b', {}, label), el);
}
const coverPair = (slug, p) => h('div', { className: 'pair' }, drop('Обычное', small(p.cover), (f) => replaceCover(slug, 'cover', f)), drop('При наведении', p.coverHover ? small(p.coverHover) : '', (f) => replaceCover(slug, 'hover', f)));

const tab = () => (win.location.pathname.slice(base.length).startsWith('3d') ? '3d' : 'graphic');
function moveCard(slug, d) {
  const name = tab(), at = (p) => (p.section === name ? p : p.alsoIn?.section === name ? p.alsoIn : null);
  const list = Object.keys(docs).filter((f) => f.startsWith('projects/') && at(docs[f])).sort((a, b) => at(docs[a]).order - at(docs[b]).order), n = list.indexOf(`projects/${slug}`);
  if (n + d < 0 || n + d >= list.length) return;
  [list[n], list[n + d]] = [list[n + d], list[n]];
  const changes = {};
  list.forEach((f, i) => { if (at(docs[f]).order !== i + 1) { const next = clone(docs[f]); at(next).order = i + 1; changes[f] = next; } });
  sel = { kind: 'p', path: slug, slug };
  return commit(changes);
}
function removeProject(slug) {
  const d = dialog('Удалить проект?', [h('p', {}, `«${project(slug).title}» исчезнет с сайта. Картинки останутся на компьютере, удаление можно отменить через Ctrl+Z, пока редактор открыт.`)],
    [btn('Удалить', async () => { d.close(); sel = null; const here = doc.body.dataset.doc === slug; undo.push({ before: { [`projects/${slug}`]: project(slug) }, after: { [`projects/${slug}`]: null }, time: 0 }); redo = []; put({ [`projects/${slug}`]: null }); if (here) { await flush(); open(''); } else refresh(); }, 'danger')]);
}
function pagePanel() {
  const slug = doc.body.dataset.doc, p = project(slug), f = `projects/${slug}`, m = p.masthead;
  const masthead = async () => { const [x] = await pick(`${IMAGES},${VIDEOS}`), [r] = x ? await upload([x], 'media', slug) : []; if (r) edit(f, (d) => { const o = d.masthead ??= { title: d.title, text: d.subtitle }; delete o.video; delete o.image; o[isVideo(r.id) ? 'video' : 'image'] = r.id; }); };
  return ['Страница проекта', note('Нажмите на текст, картинку или блок на странице, чтобы его изменить. Картинки и видео можно перетаскивать прямо из папки.'), adds('Добавить в конец страницы'),
    h('h3', {}, 'Обложка в разделе'), coverPair(slug, p),
    h('h3', {}, 'Первый экран'), h('div', { className: 'btns' }, btn(m ? 'Заменить видео или картинку' : 'Добавить видео или картинку', masthead), m && btn('Убрать', () => edit(f, (d) => { delete d.masthead; }), 'danger')),
    m && check('Страница наезжает на него при прокрутке', !!m.fixed, (v) => edit(f, (d) => { d.masthead.fixed = v; })),
    h('h3', {}, 'Настройки'), choose('Раздел', p.section, [['graphic', docs.site.nav.graphic], ['3d', docs.site.nav['3d']]], (v) => edit(f, (d) => { d.section = v; d.order = lastOrder(v); if (d.alsoIn?.section === v) delete d.alsoIn; })),
    field('Для поисковиков', p.description, (v) => edit(f, (d) => { if (v.trim()) d.description = v; else delete d.description; }, { refresh: false, tag: `desc:${slug}` }), true),
    h('div', { className: 'btns' }, btn('Удалить проект', () => removeProject(slug), 'danger'))];
}
const lastOrder = (s) => 1 + Math.max(0, ...Object.values(docs).flatMap((d) => [d.section === s ? d.order : 0, d.alsoIn?.section === s ? d.alsoIn.order : 0]));
const dist = (label, key, el, prop) => number(label, docs.theme.layout[key] ?? parseFloat(win.getComputedStyle(el)[prop]) / kOf(el), { max: 200 }, (v) => v <= 1000 && layout(key, v));
const clearLayout = (...keys) => keys.some((k) => k in docs.theme.layout) && h('div', { className: 'btns' }, btn('Вернуть как было', () => { edit('theme', (t) => { keys.forEach((k) => delete t.layout[k]); }, { refresh: false }); doc.getElementById('theme').textContent = themeCss(docs.theme, base); render(); }));

function content() {
  const el = find();
  if (!el) {
    if (doc.body.dataset.doc) return pagePanel();
    if (!doc.querySelector('.covers')) return ['Страница', note('Нажмите на любую надпись, чтобы изменить её текст и оформление.')];
    const strip = doc.querySelector('.strip');
    return ['Раздел с обложками', note('Один щелчок по обложке открывает её настройки, двойной открывает страницу проекта. Название и подпись меняются прямо на карточке.'),
      win.innerWidth > 700 && h('h3', {}, 'Расстояния'), win.innerWidth > 700 && number('Между обложками', docs.theme.layout.coverGap ?? parseFloat(win.getComputedStyle(strip).getPropertyValue('--gap')) / kOf(strip), { max: 120 }, (v) => v <= 1000 && layout('coverGap', v)), clearLayout('coverGap')];
  }
  if (sel.kind === 'b') { const out = blockPanel(); return [...out, adds()]; }
  if (sel.kind === 'i') return ['Картинка в сетке', btn('Заменить картинку', () => replaceSrc(IMAGES)), captions(), h('h3', {}, 'Вся сетка'), btn('Настроить сетку', () => select({ kind: 'b', path: owner(sel), slug: sel.slug }))];
  if (sel.kind === 'empty') return ['Пустое место', adds('Добавить сюда')];
  if (sel.kind === 'f' || sel.kind === 's') return ['Текст', textPanel(), sel.kind === 'f' && sel.path === 'title' && note('Название одно и то же на обложке и на странице проекта, а оформление у них раздельное.')];
  if (sel.kind === 'p') {
    const p = project(sel.slug), { slug } = sel;
    return [p.title, coverPair(slug, p), note('Лучше всего картинки 4:3 шириной от 1440 px. Другие обрежутся по краям.'), check('Показать картинку при наведении', el.classList.contains('show2'), (v) => el.classList.toggle('show2', v)),
      h('div', { className: 'btns' }, btn('← Раньше', () => moveCard(slug, -1)), btn('Позже →', () => moveCard(slug, 1))),
      h('div', { className: 'btns' }, btn('Открыть страницу проекта', () => open(`${slug}/`), 'main')),
      check('Страница ещё не готова: на сайте видна только обложка', !!p.draft, (v) => edit(file(), (d) => { if (v) d.draft = true; else delete d.draft; })),
      h('div', { className: 'btns' }, btn('Удалить проект', () => removeProject(slug), 'danger'))];
  }
  if (sel.kind === 'site-header') return ['Шапка сайта', note('Расстояния меняются на всех страницах.'), dist('Поле сверху', 'headerTop', el, 'paddingTop'), dist('Поле снизу', 'headerBottom', el, 'paddingBottom'), clearLayout('headerTop', 'headerBottom')];
  if (sel.kind === 'page-header') return ['Заголовок страницы', note('Расстояния меняются на всех страницах.'), dist('Поле сверху', 'titleTop', el, 'paddingTop'), dist('Поле снизу', 'titleBottom', el, 'paddingBottom'), clearLayout('titleTop', 'titleBottom')];
  return pagePanel();
}
function render() {
  if (!doc || viewing) return;
  if (panel.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.matches('[type=text], [type=number], [type=range], textarea') && render.key === JSON.stringify([sel, scope])) return; // не отнимать поле, в котором печатают
  const key = JSON.stringify([sel, scope]), y = render.key === key ? panel.scrollTop : 0;
  const [title, ...rest] = content();
  panel.replaceChildren(h('h2', {}, title), ...rest.flat(3).filter(Boolean));
  panel.scrollTop = y; render.key = key;
  ui.tools();
}

/* ---------- окна ---------- */
function dialog(title, body, actions) {
  const d = h('dialog', { onclose: () => d.remove() }, h('h2', {}, title), ...body, h('div', { className: 'btns' }, btn('Отмена', () => d.close()), ...actions.filter(Boolean)));
  document.body.append(d); d.showModal();
  return d;
}
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e', ю: 'yu', я: 'ya' };
const slugify = (s) => [...s.toLowerCase()].map((c) => LAT[c] ?? c).join('').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-|-$/g, '');
function newProject() {
  const files = {}, title = h('input', { type: 'text', placeholder: 'My New Project' }), subtitle = h('input', { type: 'text', placeholder: 'Blender, Photoshop' }), slug = h('input', { type: 'text' });
  const section = h('select', {}, h('option', { value: 'graphic', selected: tab() === 'graphic' }, docs.site.nav.graphic), h('option', { value: '3d', selected: tab() === '3d' }, docs.site.nav['3d']));
  let typedSlug = false;
  title.addEventListener('input', () => { if (!typedSlug) slug.value = slugify(title.value); });
  slug.addEventListener('input', () => { typedSlug = true; });
  const take = (key) => (f, el) => { files[key] = f; el.textContent = ''; el.style.backgroundImage = `url("${URL.createObjectURL(f)}")`; };
  const create = h('button', { className: 'main', onclick: async () => {
    const id = slugify(slug.value);
    if (!title.value.trim() || !id) return toast('Впишите название. Если оно без букв, впишите и адрес латиницей');
    if (project(id)) return toast('Проект с таким адресом уже есть, измените адрес');
    if (!files.cover) return toast('Добавьте картинку обложки');
    create.disabled = true; create.textContent = 'Готовлю картинки…';
    const [cover] = await upload([files.cover], 'cover', id), [hover] = cover && files.hover ? await upload([files.hover], 'hover', id) : [];
    if (!cover || (files.hover && !hover)) { create.disabled = false; create.textContent = 'Создать'; return; }
    const json = { title: title.value.trim(), subtitle: subtitle.value.trim(), section: section.value, order: lastOrder(section.value), cover: cover.id, ...(hover && { coverHover: hover.id }), imageLabel: section.value === '3d' ? 'render' : 'image', blocks: [] };
    undo.push({ before: { [`projects/${id}`]: null }, after: { [`projects/${id}`]: json }, time: 0 }); redo = [];
    put({ [`projects/${id}`]: json }); await flush(); d.close();
    if (project(id)) open(`${id}/`);
  } }, 'Создать');
  const d = dialog('Новый проект', [row('Название', title), row('Подпись', subtitle), row('Раздел', section), row('Адрес', slug), h('div', { className: 'pair' }, drop('Обложка: обычное состояние', '', take('cover')), drop('Обложка: при наведении', '', take('hover'))), note('Лучше всего картинки 4:3 шириной от 1440 px.')], [create]);
  title.focus();
}

/* ---------- публикация ---------- */
let watching = false;
/** Следить за публикацией до конца; окно можно закрыть, итог покажется внизу */
async function watchPublish(show) {
  if (watching) return;
  watching = true; $('#publish').disabled = true; $('#publish').textContent = 'Публикую…';
  try {
    for (;;) {
      const { job } = await api('publish');
      show(job?.text ?? '');
      if (!job || job.step === 'done' || job.step === 'failed') { if (job) toast(job.text, job.step === 'done'); break; }
      await new Promise((r) => setTimeout(r, 1500));
    }
  } catch (e) { toast(e.message); } finally { watching = false; $('#publish').disabled = false; $('#publish').textContent = 'Опубликовать'; }
}
async function publishDialog() {
  finishTyping(); await flush();
  if (dirty.size) return toast('Последняя правка не сохранилась. Исправьте её и попробуйте снова');
  const text = h('div', {}, note('Смотрю, что изменилось…')), go = btn('Опубликовать', async () => {
    go.remove(); d.querySelector('.btns button').textContent = 'Закрыть';
    try { await api('publish', { method: 'POST' }); await watchPublish((t) => text.replaceChildren(h('p', {}, t))); } catch (e) { text.replaceChildren(h('p', {}, e.message)); }
  }, 'main');
  go.disabled = true;
  const d = dialog('Опубликовать на сайте', [text], [go]);
  try {
    const { changes, stop } = await api('publish');
    go.disabled = !!stop || !changes?.length;
    text.replaceChildren(...(stop ? [h('p', {}, stop)] : changes?.length ? [note('На сайт отправятся:'), h('ul', {}, changes.map((t) => h('li', {}, t)))] : [h('p', {}, 'Новых правок нет: на сайте всё то же, что и здесь.')]));
  } catch (e) { text.replaceChildren(h('p', {}, e.message)); }
}
$('#publish').addEventListener('click', publishDialog);

/* ---------- верхняя полоса ---------- */
let width = 1440;
function fit() {
  const s = $('#stage'), w = s.clientWidth, tall = s.clientHeight, real = width === 1440 ? Math.max(w, 1280) : width, k = Math.min(1, w / real);
  frame.style.width = `${real}px`; frame.style.height = `${tall / k}px`; frame.style.transform = `scale(${k}) translateX(-50%)`;
}
new ResizeObserver(fit).observe($('#stage'));
$('#device').addEventListener('click', (e) => { if (!e.target.dataset.w) return; width = +e.target.dataset.w; for (const b of e.currentTarget.children) b.classList.toggle('on', b === e.target); fit(); setTimeout(render, 100); });
$('#pages').addEventListener('change', async (e) => { finishTyping(); await flush(); open(e.target.value); });
$('#new').addEventListener('click', () => { finishTyping(); newProject(); });
$('#undo').addEventListener('click', back);
$('#redo').addEventListener('click', forth);
$('#view').addEventListener('click', async () => {
  finishTyping(); stopTyping(); await flush();
  viewing = !viewing; sel = null;
  document.body.classList.toggle('view', viewing); $('#view').setAttribute('aria-pressed', viewing); $('#view').textContent = viewing ? 'Вернуться к правке' : 'Просмотр';
  win.location.reload();
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => e.preventDefault()); // файл мимо цели не должен открыться вместо редактора

try { await load(); buttons(); await open(''); } catch (e) { toast(e.message); }
