// Поведение UDO на сайте: на обложках прыгает по карточкам, в проекте сидит в углу и говорит.
// Сам персонаж (модель, шейдер, прыжок) лежит в udo.js.
import { COSTUMES } from '../data/udo-costumes';
import { LINES } from '../data/udo-lines';
import { MOODS, Udo } from './udo.js';

// Реплики в проектах лежат в src/data/udo-lines.ts, а эти звучат при клике на персонажа, в случайном порядке
const POKE = ['Hee hee, that tickles!', "Boop! Good thing I'm clay.", 'Again, again!',
  "Careful, you'll leave a fingerprint.", 'I felt that in both ears.', 'Do I look rounder now?', 'You found my secret button.', "Was that a hug? I'll take it."];
const SHOW = 5000, PAUSE = 3000; // реплика видна 5 с, новая появляется не чаще раза в 3 с

type From = { x: number; y: number; time: number; path: string; mode: string };
const KEY = 'udo', root = document.documentElement, title = document.body.dataset.project, mode = title ? 'project' : 'covers';
const cards = [...document.querySelectorAll<HTMLAnchorElement>('.cover')], tops = cards.map((c) => c.querySelector('.cover-image')!);
const page = location.pathname.split('/').filter(Boolean).at(-1)!, lines = title ? LINES[page] ?? [] : [], costume = title ? COSTUMES[page] : undefined;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const size = () => parseFloat(getComputedStyle(root).getPropertyValue('--udo')); // рост задан в global.css вместе с отступами

// запись с прошлой страницы: читается один раз и сразу удаляется
const take = (): From | undefined => {
  try { const s = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return s ? JSON.parse(s) : undefined; } catch { /* хранилище закрыто */ }
};
const fresh = (f?: From) => f && f.mode !== mode && Date.now() - f.time < 10000 ? f : undefined;

async function start() {
  const layer = document.createElement('div'), say = document.createElement('div');
  layer.id = 'udo'; say.setAttribute('role', 'status');
  layer.append(say); document.body.append(layer);
  const from = take();
  const models = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/models`;
  const u: any = await Udo.create({ src: `${models}/udo.glb`, size: size(), parent: layer, still, costume: costume && { ...costume, src: `${models}/costumes/${costume.file}.glb` } })
    .catch((e) => { layer.remove(); throw e; });

  let at = 0, hover = 0, sayT = 0, seen = -1, next = -1, nextT = 0, said = -PAUSE, landed = false;
  // точка, где стоит персонаж: верх карточки или правый нижний угол; у карточки на краю ленты - её видимая часть
  const fit = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  const top = (i: number) => {
    const r = tops[i].getBoundingClientRect(), m = u.size * .55, foot = u.size * .2;
    return [fit(fit(r.left + r.width / 2, m, layer.clientWidth - m), r.left + foot, r.right - foot), r.top + 3];
  };
  const middle = (i: number) => { const r = tops[i].getBoundingClientRect(); return r.left + r.width / 2; };
  const inside = (i: number) => middle(i) > 0 && middle(i) < layer.clientWidth;
  const spot = () => title ? [layer.clientWidth - Math.max(64, u.size * .75), innerHeight - 22] : top(at);
  const talk = (t: string, ms: number) => { say.textContent = t; say.style.opacity = '1'; clearTimeout(sayT); sayT = window.setTimeout(hush, ms); };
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
      const seenCard = (i: number) => { const y = top(i)[1]; return y > u.size * .5 && y < innerHeight && inside(i); };
      const same = cards.findIndex((c, i) => c.pathname === f?.path && seenCard(i));
      at = Math.max(0, same < 0 ? cards.findIndex((_, i) => seenCard(i)) : same);
    }
    if (f) { u.place(f.x, f.y); go(land); } else { const [x, y] = spot(); u.place(x, y); land?.(); }
  };
  // Реплики идут по порядку. Если за паузу промелькнуло несколько мест, звучит только последняя.
  const heads = [...document.querySelectorAll<HTMLElement>('main h2, main h3')];
  const reached = ([when]: (typeof lines)[number]) => {
    if (when === 'start') return true;
    const way = root.scrollHeight - innerHeight, y = Math.max(0, scrollY);
    if (typeof when === 'number') return way > 0 && y / way * 100 >= when - .5;
    const h = heads.find((h) => h.textContent!.trim() === when);
    if (!h) return false;
    // Заголовок поднялся в верхнюю треть экрана, прежние картинки уже ушли. У конца страницы ему
    // не хватает прокрутки, поэтому там реплика звучит раньше, чтобы не слиться с последней.
    const top = h.getBoundingClientRect().top + y;
    return y >= Math.min(top - innerHeight * .35, Math.max(top - innerHeight * .85, way - innerHeight * .3));
  };
  const speak = () => {
    const [, text, mood, jump] = lines[next], [eyes, mouth = eyes] = mood.split(' ');
    MOODS[mood as keyof typeof MOODS] ??= [MOODS[eyes as keyof typeof MOODS][0], MOODS[mouth as keyof typeof MOODS][1]];
    said = performance.now(); talk(text, SHOW); u.mood(mood, SHOW);
    if (jump) go();
  };
  const check = () => {
    const i = landed ? lines.findLastIndex(reached) : -1;
    if (i <= seen) return;
    seen = next = i; clearTimeout(nextT);
    nextT = window.setTimeout(speak, Math.max(0, said + PAUSE - performance.now()));
  };
  arrive(fresh(from), () => { landed = true; check(); });

  // Уход со страницы. Ctrl+клик и новая вкладка сюда не попадают.
  addEventListener('pagehide', () => {
    clearTimeout(hover); clearTimeout(nextT); hush();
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
    addEventListener('scroll', check, { passive: true });
  } else {
    // задержка 160 мс, чтобы он не метался, когда курсор просто пролетает мимо
    const later = (f: () => void) => { clearTimeout(hover); hover = window.setTimeout(f, 160); };
    // следим за движением, а не за входом на карточку: курсор мог стоять на ней ещё до загрузки или приехать туда с прокруткой
    let aim = -1, mouse = !matchMedia('(hover: none)').matches;
    addEventListener('pointermove', (e) => {
      mouse = e.pointerType === 'mouse';
      const i = mouse ? cards.indexOf((e.target as Element).closest?.('.cover') as HTMLAnchorElement) : -1;
      if (!mouse || i === aim) return;
      aim = i; clearTimeout(hover);
      if (i >= 0 && i !== at) later(() => { aim = -1; toCard(i); });
    });
    document.addEventListener('pointerleave', () => { if (aim >= 0) { aim = -1; clearTimeout(hover); } });
    cards.forEach((c, i) => c.addEventListener('focus', () => toCard(i)));
    // прокрутка остановилась: на карточку под курсором, иначе на ближайшую к центру (мышью - только если его карточка уехала из ленты)
    const box = document.querySelector('.covers')!;
    const settle = (strip: boolean) => later(() => {
      aim = -1;
      if (strip !== box.scrollWidth > box.clientWidth) return; // лента листается вбок, сетка - вместе со страницей
      const under = !mouse ? -1 : cards.findIndex((c, i) => c.matches(':hover') && Math.abs(middle(i) - layer.clientWidth / 2) < (layer.clientWidth + c.clientWidth) / 2 - u.size); // виден ли край под курсором
      if (under >= 0) return toCard(under);
      if (mouse && inside(at)) return;
      const d = cards.map((c, i) => { const r = c.getBoundingClientRect(); return Math.abs(strip ? middle(i) - layer.clientWidth / 2 : r.top + r.height / 2 - innerHeight / 2); }), m = Math.min(...d);
      if (d[at] > m + 20) toCard(d.indexOf(m));
    });
    box.addEventListener('scroll', () => settle(true), { passive: true });
    addEventListener('scroll', () => settle(false), { passive: true });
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
    const off = !u.jumping && (u.py < 0 || u.py - u.size * 1.5 > innerHeight || Math.abs(u.px - layer.clientWidth / 2) > layer.clientWidth / 2 + u.size);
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
