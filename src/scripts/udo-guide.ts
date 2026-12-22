// Поведение UDO на сайте: на обложках прыгает по карточкам, в проекте сидит в углу и говорит.
// Сам персонаж (модель, шейдер, прыжок) лежит в udo.js.
import { Udo } from './udo.js';

// Все реплики. Язык текста указан в say.lang ниже.
const LINES = [
  'Это {title}. Листай, я посижу тут.',   // проект открыт
  'Тут начинается самое интересное.',     // прокручена 1/3
  'Я тоже 3D, если что.',                 // прокручено 2/3
  'Всё! Возвращаемся к проектам?',        // конец
  // остальные звучат при клике на персонажа, в случайном порядке
  'Ай, щекотно!',
  'Я из пластилина, мне не больно.',
  'Ещё!',
];
const POKE = LINES.slice(4);

type From = { x: number; y: number; time: number; path: string; mode: string };
const KEY = 'udo', root = document.documentElement, title = document.body.dataset.project, mode = title ? 'project' : 'covers';
const cards = [...document.querySelectorAll<HTMLAnchorElement>('.cover')], tops = cards.map((c) => c.querySelector('.cover-image')!);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const size = () => parseFloat(getComputedStyle(root).getPropertyValue('--udo')); // рост задан в global.css вместе с отступами

// запись с прошлой страницы: читается один раз и сразу удаляется
const take = (): From | undefined => {
  try { const s = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return s ? JSON.parse(s) : undefined; } catch { /* хранилище закрыто */ }
};
const fresh = (f?: From) => f && f.mode !== mode && Date.now() - f.time < 10000 ? f : undefined;

async function start() {
  const layer = document.createElement('div'), say = document.createElement('div');
  layer.id = 'udo'; say.lang = 'ru'; say.setAttribute('role', 'status');
  layer.append(say); document.body.append(layer);
  const from = take();
  const u: any = await Udo.create({ src: `${import.meta.env.BASE_URL.replace(/\/$/, '')}/models/udo.glb`, size: size(), parent: layer, still })
    .catch((e) => { layer.remove(); throw e; });

  let at = 0, seen = 0, hover = 0, sayT = 0;
  // точка, где стоит персонаж: верх карточки или правый нижний угол
  const top = (i: number) => { const r = tops[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + 3]; };
  const spot = () => title ? [layer.clientWidth - Math.max(64, u.size * .75), innerHeight - 22] : top(at);
  const talk = (t: string, ms = 5000) => { say.textContent = t.replace('{title}', () => title!); say.style.opacity = '1'; clearTimeout(sayT); sayT = window.setTimeout(hush, ms); };
  const hush = () => { say.style.opacity = '0'; };
  const go = (land?: () => void) => { const [x, y] = spot(); if (still) { u.place(x, y); land?.(); } else u.jump(x, y, land); };
  const toCard = (i: number) => {
    if (i === at) return;
    at = i;
    go(() => { if (!still) tops[i].animate([{ transform: 'none' }, { transform: 'translateY(9px)' }, { transform: 'translateY(-3px)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' }); });
  };
  // Встать на место: с записью прыгнуть из прежней точки, без неё просто стоять.
  // На обложках место - карточка открытого проекта, а если её не видно, первая видимая.
  const arrive = (f?: From, land?: () => void) => {
    if (!title) {
      const seenCard = (i: number) => { const y = top(i)[1]; return y > u.size * .5 && y < innerHeight; };
      const same = cards.findIndex((c, i) => c.pathname === f?.path && seenCard(i));
      at = Math.max(0, same < 0 ? cards.findIndex((_, i) => seenCard(i)) : same);
    }
    if (f) { u.place(f.x, f.y); go(land); } else { const [x, y] = spot(); u.place(x, y); land?.(); }
  };
  arrive(fresh(from), () => { if (title && !seen) talk(LINES[0]); });

  // Уход со страницы. Ctrl+клик и новая вкладка сюда не попадают.
  addEventListener('pagehide', () => {
    clearTimeout(hover); hush();
    try { sessionStorage.setItem(KEY, JSON.stringify({ x: u.px, y: u.py, time: Date.now(), path: location.pathname, mode })); } catch { /* хранилище закрыто */ }
  });
  // «Назад» из кэша браузера: страница оживает раньше, чем прежняя успеет сделать запись, поэтому ждём её до 0,3 с
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    const end = performance.now() + 300;
    const wait = () => {
      const f = fresh(take());
      if (!f && performance.now() < end) { layer.style.visibility = 'hidden'; requestAnimationFrame(wait); return; }
      layer.style.visibility = ''; arrive(f);
    };
    wait();
  });

  if (title) {
    const main = document.querySelector('main')!;
    addEventListener('scroll', () => {
      const r = main.getBoundingClientRect(), way = r.height - innerHeight, i = way > 0 ? Math.floor(-r.top / way * 3 + .01) : 0;
      if (i <= seen || seen >= 3) return;
      seen = Math.min(i, 3); talk(LINES[seen]); u.mood(seen === 3 ? 'wow' : 'happy', 1600);
    }, { passive: true });
  } else {
    // задержка 160 мс, чтобы он не метался, когда курсор просто пролетает мимо
    const later = (f: () => void) => { clearTimeout(hover); hover = window.setTimeout(f, 160); };
    cards.forEach((c, i) => {
      c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') later(() => toCard(i)); });
      c.addEventListener('pointerleave', () => clearTimeout(hover));
      c.addEventListener('focus', () => toCard(i));
    });
    if (matchMedia('(hover: none)').matches) addEventListener('scroll', () => later(() => {
      const d = cards.map((c) => { const r = c.getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - innerHeight / 2); }), m = Math.min(...d);
      if (d[at] > m + 20) toCard(d.indexOf(m));
    }), { passive: true });
  }

  // клик по самому персонажу; под меню и лайтбоксом он не отзывается
  const covered = () => root.classList.contains('menu-open') || !!document.querySelector('dialog[open]');
  const hit = (e: MouseEvent) => !covered() && Math.abs(e.clientX - u.px) < u.size * .48 && e.clientY < u.py && e.clientY > u.py - u.size;
  let down = false;
  addEventListener('pointermove', (e) => { u.look(e.clientX, e.clientY); root.classList.toggle('udo-over', hit(e)); });
  addEventListener('pointerdown', (e) => { down = e.button === 0 && hit(e); }, true);
  // pointerup, а не click: iOS не шлёт click на пустом месте страницы
  addEventListener('pointerup', (e) => { if (down && hit(e)) { u.s.stretch.v = -11; u.mood('happy', 1300); talk(POKE[Math.random() * POKE.length | 0], 1800); } }, true);
  addEventListener('click', (e) => { if (down && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true); // detail 0 - клавиатура

  addEventListener('resize', () => { const s = size(); if (s !== u.size) u.resize(s); });
  let last = performance.now();
  const frame = (now: number) => {
    const dt = (now - last) / 1000, [x, y] = spot(); last = now;
    if (u.jumping) Object.assign(u.want ?? u.jumping, { x, y }); // страницу прокрутили во время прыжка
    else u.place(x, y);
    const off = !u.jumping && (u.py < 0 || u.py - u.size * 1.5 > innerHeight);
    say.hidden = off;
    if (!off && !covered()) {
      if (still) { u.s.stretch.x = u.s.stretch.to; u.pose(1); u.render(); } else u.update(dt);
      const w = say.offsetWidth, left = Math.min(layer.clientWidth - w - 14, Math.max(14, u.px - w / 2));
      say.style.transform = `translate(${left}px,${Math.max(8, u.py - u.size * 1.12 - say.offsetHeight)}px)`;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
start().catch(() => {}); // нет WebGL или модели: сайт работает без персонажа
