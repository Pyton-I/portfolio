// Кнопка «Опубликовать»: сборка, проверка, коммит и пуш того, что меняет редактор. Код сайта сюда не попадает.
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const PATHS = ['src/data/projects', 'src/data/site.json', 'src/data/theme.json', 'src/data/media.json', 'public/media', 'public/fonts'];
const run = promisify(execFile);
const git = async (...args) => (await run('git', ['-c', 'core.quotepath=off', ...args], { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, maxBuffer: 1e8, timeout: 300_000 })).stdout.trim();
const mine = () => PATHS.filter((p) => fs.existsSync(p)); // пустой папки шрифтов может не быть
const old = async (file) => { try { return JSON.parse(await git('show', `HEAD:${file}`)); } catch { return null; } };
const ours = (f) => PATHS.some((p) => f === p || f.startsWith(`${p}/`));
const lines = (s) => s.split('\n').filter(Boolean);
class Stop extends Error {}

/** Что изменилось с последней публикации, словами */
async function changes() {
  // без trim: первый столбец строки может быть пробелом
  const { stdout } = await run('git', ['-c', 'core.quotepath=off', 'status', '--porcelain', '-uall', '--no-renames', '--', ...PATHS], { maxBuffer: 1e8 });
  const files = lines(stdout).map((l) => ({ code: l.slice(0, 2).trim(), file: l.slice(3).replace(/^"|"$/g, '') })), out = [], names = [];
  for (const { code, file } of files) {
    const slug = file.match(/^src\/data\/projects\/(.+)\.json$/)?.[1];
    if (!slug) continue;
    const gone = code.includes('D'), json = gone ? await old(file) : JSON.parse(fs.readFileSync(file, 'utf8'));
    names.push(slug);
    out.push(`${gone ? 'Удалён проект' : code === '??' || code.includes('A') ? 'Новый проект' : 'Изменён проект'} «${json?.title ?? slug}»`);
  }
  const has = (f) => files.some((x) => x.file === f);
  if (has('src/data/theme.json')) { out.push('Общее оформление сайта'); names.push('theme'); }
  if (has('src/data/site.json')) { out.push('Имя, меню и другие постоянные надписи'); names.push('site texts'); }
  if (has('src/data/media.json')) {
    const was = await old('src/data/media.json') ?? {}, now = JSON.parse(fs.readFileSync('src/data/media.json', 'utf8'));
    out.push(`Новых картинок и видео: ${Object.keys(now).filter((id) => !was[id]).length}`); names.push('media');
  }
  if (files.length && !out.length) { out.push('Файлы картинок и шрифтов'); names.push('files'); }
  return { files, out, names };
}

/** Сколько коммитов разошлось с GitHub. Чужой код вместе с правками не отправляем */
async function compare() {
  if (await git('branch', '--show-current') !== 'main') throw new Stop('Проект сейчас не в ветке main. Напишите Claude, чтобы он закончил работу над кодом');
  try { await git('fetch', 'origin', 'main'); } catch { throw new Stop('Нет связи с GitHub. Проверьте интернет и попробуйте снова'); }
  const [behind, ahead] = (await git('rev-list', '--left-right', '--count', 'origin/main...HEAD')).split(/\s+/).map(Number);
  if (behind) throw new Stop('На GitHub есть более новая версия сайта. Напишите Claude, чтобы он их объединил');
  if (ahead && lines(await git('diff', '--name-only', 'origin/main', 'HEAD')).some((f) => !ours(f))) throw new Stop('Есть неопубликованные изменения в коде сайта. Напишите Claude, чтобы он их проверил и отправил');
  return ahead;
}

async function build() {
  const env = { ...process.env };
  for (const k of ['EDIT', 'NODE_ENV', 'DEV', 'PROD', 'MODE']) delete env[k]; // собираем обычный сайт, а не редактор
  for (const args of [['node_modules/astro/bin/astro.mjs', 'build'], ['scripts/check.mjs']]) {
    try { await run(process.execPath, args, { env, maxBuffer: 1e8, timeout: 600_000 }); } catch (e) {
      const text = `${e.stdout ?? ''}\n${e.stderr ?? ''}`.replace(/\x1b\[[\d;]*m/g, '');
      console.error(text);
      throw new Stop(`Сайт не прошёл проверку, ничего не отправлено. ${lines(text).filter((l) => /error|нет |битая|путь|больше/i.test(l)).slice(-3).join(' ').slice(0, 300)}`);
    }
  }
}

/** Ждать, пока GitHub соберёт и выложит сайт */
async function deployed(sha) {
  const repo = (await git('remote', 'get-url', 'origin')).match(/github\.com[/:]([^/]+\/[^/]+?)(\.git)?$/)?.[1];
  if (!repo) return null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 15_000));
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/runs?head_sha=${sha}`, { headers: { 'user-agent': 'site-editor' } }).then((x) => x.json()).catch(() => null);
    const job = r?.workflow_runs?.[0];
    if (job?.status === 'completed') return job.conclusion === 'success';
  }
  return null;
}

let job = null; // { step: build | push | deploy | done | failed, text }
export async function publishState() {
  if (job && !['done', 'failed'].includes(job.step)) return { job };
  try {
    const ahead = await compare(), { out } = await changes();
    return { job, changes: out.length || !ahead ? out : ['Правки, которые в прошлый раз не удалось отправить'] };
  } catch (e) { if (e instanceof Stop) return { job, changes: [], stop: e.message }; throw e; }
}

/** inTurn: очередь записи редактора. Пока идёт сборка, файлы не меняются, и уходит ровно то, что проверено */
export function publish(inTurn) {
  if (job && !['done', 'failed'].includes(job.step)) return;
  job = { step: 'build', text: 'Собираю и проверяю сайт…' };
  (async () => {
    const sha = await inTurn(async () => {
      const ahead = await compare(), { files, names } = await changes();
      if (!files.length && !ahead) throw new Stop('Новых правок нет');
      await build();
      job = { step: 'push', text: 'Отправляю на GitHub…' };
      if (files.length) {
        const paths = [...new Set([...mine(), ...files.map((f) => f.file)])];
        await git('add', '-A', '--', ...mine());
        await git('commit', '-m', `Update content: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` and ${names.length - 6} more` : ''}`, '--', ...(paths.length > 200 ? mine() : paths));
      }
      try { await git('push', 'origin', 'main'); } catch (e) { console.error(e.stderr); throw new Stop('GitHub не принял правки. Они сохранены на компьютере, попробуйте опубликовать ещё раз'); }
      return git('rev-parse', 'HEAD');
    });
    job = { step: 'deploy', text: 'Отправлено. GitHub обновляет сайт, это займёт пару минут…' };
    const ok = await deployed(sha);
    job = ok === false ? { step: 'failed', text: 'GitHub не смог собрать сайт, на нём осталась прежняя версия. Напишите Claude' }
      : { step: 'done', text: ok ? 'Опубликовано. Если видите старую версию, обновите страницу сайта через Ctrl+F5' : 'Правки отправлены, но узнать, обновился ли сайт, не получилось. Проверьте его через несколько минут' };
  })().catch((e) => { if (!(e instanceof Stop)) console.error(e); job = { step: 'failed', text: e instanceof Stop ? e.message : 'Публикация не удалась. Подробности в окне редактора, покажите их Claude' }; });
}
