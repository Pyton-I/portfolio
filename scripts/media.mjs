// Готовит медиа для сайта: оригиналы (вне репозитория) -> public/media + src/data/media.json
// Запуск: npm run media            (папка оригиналов: ../portfolio-originals или переменная ORIGINALS)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';

const run = async (...args) => (await promisify(execFile)(...args)).stdout;
export const SRC = process.env.ORIGINALS || path.resolve('../portfolio-originals');
export const OUT = 'public/media';
export const MANIFEST = 'src/data/media.json';
const WIDTHS = [480, 960, 1600];
const MAX = 2560;
const COVER_MAX = 1440;

/** Картинка любого размера -> WebP нескольких ширин. Возвращает запись для media.json */
export async function image(input, id) {
  const animated = ((await sharp(input).metadata()).pages ?? 1) > 1;
  if (animated) {
    const m = await sharp(input).metadata();
    const rel = `media/${id}.gif`;
    fs.copyFileSync(input, path.join('public', rel));
    return { width: m.width, height: m.pageHeight ?? m.height, animated: true, files: [[m.width, rel]] };
  }
  const isCover = id.startsWith('covers/');
  const meta = await sharp(input).rotate().toBuffer({ resolveWithObject: true }).then((r) => r.info);
  const full = Math.min(meta.width, isCover ? COVER_MAX : MAX);
  const widths = [...WIDTHS.filter((w) => w < full * 0.9), full];
  const out = [];
  for (const w of widths) {
    const rel = `media/${id}-${w}.webp`;
    await sharp(input).rotate().resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 84, effort: 5 }).toFile(path.join('public', rel));
    out.push([w, rel]);
  }
  const entry = { width: full, height: Math.round((meta.height * full) / meta.width), files: out };
  if (id.endsWith('-cover')) {
    entry.og = `media/${id}-og.jpg`;
    await sharp(input).rotate().resize({ width: 1200, height: 630, fit: 'cover' })
      .flatten({ background: '#1a1b1d' }).jpeg({ quality: 82 }).toFile(path.join('public', entry.og));
  }
  return entry;
}

/** Видео -> MP4 и кадр-заставка */
export async function video(input, id) {
  const probe = JSON.parse(await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name,width,height,pix_fmt', '-of', 'json', input])).streams[0];
  const rel = `media/${id}.mp4`;
  const ready = probe.codec_name === 'h264' && probe.width <= 1920 && probe.pix_fmt === 'yuv420p';
  const codec = ready ? ['-c', 'copy']
    : ['-vf', "scale='min(1920,iw)':-2", '-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k'];
  await run('ffmpeg', ['-y', '-v', 'error', '-i', input, ...codec, '-movflags', '+faststart', path.join('public', rel)]);
  const poster = `media/${id}-poster.webp`;
  await run('ffmpeg', ['-y', '-v', 'error', '-i', path.join('public', rel), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', path.join('public', poster)]);
  const width = Math.min(1920, probe.width);
  return { width, height: 2 * Math.round((probe.height * width) / probe.width / 2), video: rel, poster };
}

if (import.meta.main) {
  const old = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
  const manifest = {};
  const byHash = new Map();

  const files = fs.readdirSync(SRC, { recursive: true })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.(jpe?g|png|webp|gif|mp4|mov|webm)$/i.test(f) && !f.startsWith('site/'))
    .sort();

  const exists = (m) => [...(m.files ?? []).map((f) => f[1]), m.video, m.poster, m.og]
    .filter(Boolean).every((f) => fs.existsSync(path.join('public', f)));

  const jobs = [];
  for (const file of files) {
    const id = file.replace(/\.\w+$/, '');
    if (manifest[id]) throw new Error(`Два оригинала с одним именем: ${id}`);
    const hash = createHash('sha1').update(fs.readFileSync(path.join(SRC, file))).digest('hex').slice(0, 16);
    manifest[id] = {};
    if (byHash.has(hash)) { manifest[id] = { sameAs: byHash.get(hash) }; continue; }
    byHash.set(hash, id);
    if (old[id]?.hash === hash && exists(old[id])) { manifest[id] = old[id]; continue; }
    jobs.push(async () => {
      fs.mkdirSync(path.dirname(path.join(OUT, id)), { recursive: true });
      const entry = /\.(mp4|mov|webm)$/i.test(file) ? await video(path.join(SRC, file), id) : await image(path.join(SRC, file), id);
      manifest[id] = { hash, ...entry };
    });
  }
  const total = jobs.length;
  // оригинала здесь нет, но готовые файлы на месте: запись не теряем
  for (const [id, m] of Object.entries(old)) if (!manifest[id] && (m.sameAs || exists(m))) manifest[id] = m;
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
  console.log(`оригиналов: ${files.length}, обработано: ${total}, повторов: ${Object.values(manifest).filter((m) => m.sameAs).length}`);
}
