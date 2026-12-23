// Проверка готовой сборки dist: битые ссылки и файлы, alt, внешние загрузки, размер
import fs from 'node:fs';
import path from 'node:path';
const DIST = 'dist', BASE = '/portfolio/', ORIGIN = 'https://pyton-i.github.io';
const files = fs.readdirSync(DIST, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.join(f.parentPath, f.name));
const errors = [], size = files.reduce((s, f) => s + fs.statSync(f).size, 0);
const used = new Set();
let links = 0, images = 0;
const check = (page, ref) => {
  let u = ref.replaceAll('&amp;', '&').replaceAll('&#38;', '&');
  if (/^(mailto:|data:|#)/.test(u)) return;
  if (u.startsWith(ORIGIN)) u = u.slice(ORIGIN.length);
  if (/^(https?:)?\/\//.test(u)) return;
  u = decodeURI(u.split(/[?#]/)[0]);
  links++;
  if (!u.startsWith(BASE)) return errors.push(`${page}: путь без ${BASE}: ${ref}`);
  const p = path.join(DIST, u.slice(BASE.length), u.endsWith('/') ? 'index.html' : '');
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) errors.push(`${page}: битая ссылка ${ref}`);
  else used.add(path.normalize(p));
};
const all = files.filter((f) => f.endsWith('.html')), moved = all.filter((f) => /http-equiv="refresh"/.test(fs.readFileSync(f, 'utf8')));
const pages = all.filter((f) => !moved.includes(f));
for (const f of moved) check(f, fs.readFileSync(f, 'utf8').match(/url=([^"]+)"/)[1]); // перенаправления со старых адресов
for (const f of pages) {
  const h = fs.readFileSync(f, 'utf8');
  for (const m of h.matchAll(/\s(?:href|src|poster)="([^"]*)"/g)) check(f, m[1]);
  for (const m of h.matchAll(/\ssrcset="([^"]*)"/g)) m[1].split(', ').forEach((s) => check(f, s.split(' ')[0]));
  for (const m of h.matchAll(/og:image" content="([^"]*)"/g)) check(f, m[1]);
  for (const m of h.matchAll(/<(img|video|source|script|link|iframe|model-viewer)\b[^>]*?\s(?:src|href)="((?:https?:)?\/\/[^"]*)"/g))
    if (!m[2].startsWith(ORIGIN)) errors.push(`${f}: внешняя загрузка ${m[2]}`);
  for (const m of h.matchAll(/<img\b[^>]*>/g)) { images++; if (!/\salt[=\s>]/.test(m[0])) errors.push(`${f}: img без alt`); }
  if (!/<title>[^<]+/.test(h) || !/name="description" content="[^"]+/.test(h)) errors.push(`${f}: нет title/description`);
}
for (const f of files.filter((f) => /\.(html|css|js)$/.test(f)))
  if (/myportfolio\.com|adobe\.(com|io)|typekit/i.test(fs.readFileSync(f, 'utf8'))) errors.push(`${f}: упоминание серверов Adobe`);
const unused = files.filter((f) => /[\\/]media[\\/]/.test(f) && !used.has(path.normalize(f)));
if (!pages.length) errors.push('в сборке нет ни одной страницы');
if (size > 300e6) errors.push('сайт больше 300 МБ');
console.log(`страниц ${pages.length}, ссылок ${links}, img ${images}, файлов ${files.length}, размер ${(size / 1e6).toFixed(1)} МБ, неиспользуемых медиа ${unused.length}`);
if (errors.length) { console.error([...new Set(errors)].slice(0, 40).join('\n')); process.exit(1); }
console.log('Ошибок нет');
