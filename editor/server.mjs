// Серверная часть редактора: отдаёт его страницу и пишет правки в файлы проекта.
// Подключается в astro.config.mjs только при EDIT=1, в сборку сайта не попадает.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { publish, publishState } from './publish.mjs';

const DATA = 'src/data', BACKUP = '.edit-backup', LIMIT = 95e6; // GitHub не принимает файлы больше 100 МБ
const PAGES = ['index', '404', 'contact', '3d-design', 'graphicdesign', 'udo-clay-2d', 'udo-clay-3d', 'media', 'models', 'fonts', '_astro'];
const STATIC = { '': 'editor/index.html', 'app.js': 'editor/app.js', 'markdown.js': 'editor/markdown.js', 'style.css': 'editor/style.css', 'style.js': 'src/lib/style.js' };
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const session = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);

class Refuse extends Error { constructor(status, message) { super(message); this.status = status; } }
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
const known = (file) => /^(site|theme|projects\/[a-z0-9][a-z0-9-]*)$/.test(file);
const disk = (file) => path.join(DATA, `${file}.json`);
const read = (file) => {
  if (!fs.existsSync(disk(file))) return { json: null, rev: '' };
  const text = fs.readFileSync(disk(file), 'utf8');
  return { json: JSON.parse(text), rev: hash(text) };
};
const write = (file, text) => { fs.writeFileSync(`${file}.tmp`, text); fs.renameSync(`${file}.tmp`, file); };

const TR = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e', ю: 'yu', я: 'ya' };
const slugify = (s) => [...s.normalize('NFC').toLowerCase()].map((c) => TR[c] ?? c).join('').normalize('NFD').replace(/[\u0300-\u036f'’]/g, '')
  .replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '');

export default function editor() {
  let queue = Promise.resolve(), vite, base = '/';
  const inTurn = (fn) => { const run = queue.then(fn); queue = run.catch(() => {}); return run; }; // записи строго по очереди

  const state = () => ({
    base,
    files: Object.fromEntries(['site', 'theme', ...fs.readdirSync(`${DATA}/projects`).filter((f) => f.endsWith('.json')).map((f) => `projects/${f.slice(0, -5)}`)].map((f) => [f, read(f)])),
    media: JSON.parse(fs.readFileSync(`${DATA}/media.json`, 'utf8')),
  });

  async function save({ file, json, rev }) {
    if (!known(file)) throw new Refuse(400, 'Неизвестный файл');
    const was = read(file);
    if (was.rev !== rev) throw new Refuse(409, 'Файл изменили в другом месте');
    if (json === null) {
      if (!file.startsWith('projects/')) throw new Refuse(400, 'Этот файл удалить нельзя');
    } else {
      if (!was.rev && PAGES.includes(file.slice(9))) throw new Refuse(400, 'Этот адрес занят, выберите другой');
      const config = await vite.ssrLoadModule('/src/content.config.ts');
      const check = (file.startsWith('projects/') ? config.project : config[file]).safeParse(json);
      if (!check.success) throw new Refuse(422, check.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    }
    // первая правка файла за сеанс: сохранить, каким он был
    const copy = path.join(BACKUP, session, `${file}.json`);
    if (was.rev && !fs.existsSync(copy)) { fs.mkdirSync(path.dirname(copy), { recursive: true }); fs.copyFileSync(disk(file), copy); }
    if (json === null) { fs.rmSync(disk(file)); return { rev: '' }; }
    const text = JSON.stringify(json, null, 2) + '\n';
    write(disk(file), text);
    return { rev: hash(text) };
  }

  async function upload(req, q) {
    const name = path.basename(decodeURIComponent(String(req.headers['x-name'] ?? '')).replaceAll('\\', '/'));
    const ext = path.extname(name).toLowerCase(), temp = path.join(os.tmpdir(), `${randomUUID()}${ext}`);
    try {
      await pipeline(req, fs.createWriteStream(temp));
      return q.get('kind') === 'font' ? font(temp, name, ext) : await inTurn(() => media(temp, name, ext, q));
    } finally { fs.rmSync(temp, { force: true }); }
  }

  function font(temp, name, ext) {
    const magic = fs.readFileSync(temp).subarray(0, 4).toString('latin1');
    if (!['.woff2', '.woff', '.ttf', '.otf'].includes(ext) || !['wOF2', 'wOFF', 'OTTO', 'true', '\0\x01\0\0'].includes(magic)) throw new Refuse(400, 'Это не шрифт. Подойдут woff2, woff, ttf, otf');
    const title = path.basename(name, path.extname(name)).replace(/[^\p{L}\p{N} _-]+/gu, ' ').trim() || 'Font';
    const base = slugify(title) || 'font';
    let file = `fonts/${base}${ext}`;
    fs.mkdirSync('public/fonts', { recursive: true });
    for (let n = 2; fs.existsSync(`public/${file}`) && !fs.readFileSync(`public/${file}`).equals(fs.readFileSync(temp)); n++) file = `fonts/${base}-${n}${ext}`;
    fs.copyFileSync(temp, `public/${file}`);
    return { name: title, file };
  }

  async function media(temp, name, ext, q) {
    const kind = q.get('kind'), project = q.get('project') ?? '', cover = kind === 'cover' || kind === 'hover', isVideo = /^\.(mp4|mov|webm)$/.test(ext);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(project)) throw new Refuse(400, 'Неизвестный проект');
    if (!isVideo && !/^\.(jpe?g|png|webp|gif)$/.test(ext)) throw new Refuse(400, `«${name}»: подойдут jpg, png, webp, gif, mp4, mov, webm`);
    if (cover && isVideo) throw new Refuse(400, 'Для обложки нужна картинка');
    const lib = await import('../scripts/media.mjs');
    const all = JSON.parse(fs.readFileSync(lib.MANIFEST, 'utf8')), sum = hash(fs.readFileSync(temp));
    const same = Object.keys(all).find((id) => all[id].hash === sum);
    if (same && !cover) return { id: same, entry: all[same] }; // этот файл на сайте уже есть
    // имя всегда новое: старые файлы не затираются, и отмена работает
    const label = slugify(path.basename(name, path.extname(name))) || 'file';
    const make = (n) => cover ? `covers/${project}${n > 1 ? `-${n}` : ''}-${kind}` : `${project}/${label}${n > 1 ? `-${n}` : ''}`;
    const taken = (id) => all[id] || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'webm'].some((e) => fs.existsSync(path.join(lib.SRC, `${id}.${e}`)));
    let n = 1;
    while (taken(make(n))) n++;
    const id = make(n);
    fs.mkdirSync(path.dirname(path.join(lib.OUT, id)), { recursive: true });
    let entry;
    try { entry = isVideo ? await lib.video(temp, id) : await lib.image(temp, id); } catch (e) {
      throw new Refuse(400, e.code === 'ENOENT' && isVideo ? 'Для видео нужна программа ffmpeg' : `Не получилось прочитать «${name}»`);
    }
    const files = [...(entry.files ?? []).map((f) => f[1]), entry.video, entry.poster, entry.og].filter(Boolean).map((f) => path.join('public', f));
    if (files.some((f) => fs.statSync(f).size > LIMIT)) { files.forEach((f) => fs.rmSync(f)); throw new Refuse(400, `«${name}» больше 95 МБ, GitHub такой файл не примет. Сожмите видео`); }
    const original = path.join(lib.SRC, `${id}${ext}`);
    fs.mkdirSync(path.dirname(original), { recursive: true });
    fs.copyFileSync(temp, original);
    all[id] = { hash: sum, ...entry };
    const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
    write(lib.MANIFEST, JSON.stringify(sorted, null, 1) + '\n');
    return { id, entry: all[id] };
  }

  async function handle(req, res, next) {
    const u = new URL(req.url, 'http://localhost');
    if (!u.pathname.startsWith('/__edit/')) return next();
    const name = u.pathname.slice(8), reply = (status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
    res.setHeader('cache-control', 'no-store');
    try {
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')) throw new Refuse(403, 'Редактор работает только на этом компьютере');
      if (req.method === 'GET' && STATIC[name]) {
        res.setHeader('content-type', `${TYPES[STATIC[name].split('.').at(-1)]}; charset=utf-8`);
        return res.end(fs.readFileSync(STATIC[name]));
      }
      // свой заголовок: чужой сайт, открытый в том же браузере, такой запрос послать не сможет
      if (req.headers['x-edit'] !== '1') throw new Refuse(403, 'Запрос не из редактора');
      if (req.method === 'GET' && name === 'state') return reply(200, state());
      if (req.method === 'POST' && name === 'save') {
        let body = '';
        for await (const part of req.setEncoding('utf8')) body += part;
        return reply(200, await inTurn(() => save(JSON.parse(body))));
      }
      if (req.method === 'POST' && name === 'upload') return reply(200, await upload(req, u.searchParams));
      if (req.method === 'GET' && name === 'publish') return reply(200, await publishState());
      if (req.method === 'POST' && name === 'publish') { publish(inTurn); return reply(200, {}); }
      throw new Refuse(404, 'Нет такого адреса');
    } catch (e) {
      if (!(e instanceof Refuse)) console.error(e);
      reply(e.status ?? 500, { error: e.message });
    }
  }

  return {
    name: 'portfolio-editor',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => { base = config.base.replace(/\/?$/, '/'); updateConfig({ vite: {
        server: { ws: false }, // страницу обновляет сам редактор, иначе она перезагружалась бы на каждой правке
        plugins: [{ name: 'portfolio-editor', enforce: 'pre', configureServer(server) { vite = server; } }],
      } }); },
      // раньше обработчиков Astro: она отвечает 404 на всё вне /portfolio/
      'astro:server:start': () => { vite.middlewares.stack.unshift({ route: '', handle }); },
    },
  };
}
