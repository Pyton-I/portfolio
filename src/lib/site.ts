import fs from 'node:fs';
import { getCollection, type CollectionEntry } from 'astro:content';
import raw from '../data/media.json';
import siteText from '../data/site.json';
import themeData from '../data/theme.json';

/** Сайт открыт в редакторе (npm run edit). В обычной сборке всегда false */
export const EDIT: boolean = import.meta.env.DEV && process.env.EDIT === '1';
// в редакторе файлы читаются с диска при каждом показе страницы, чтобы правка была видна сразу
const live = <T,>(file: string, built: T): T => EDIT ? JSON.parse(fs.readFileSync(`src/data/${file}.json`, 'utf8')) : built;
export const texts = () => live('site', siteText);
export const theme = () => live('theme', themeData);
/** Метка для редактора: какое место данных показывает элемент. На сайте её нет */
export const mark = (attrs: Record<string, string | undefined>) => EDIT ? Object.fromEntries(Object.entries(attrs).map(([k, v]) => [`data-${k}`, v])) : {};

export const SITE = {
  title: 'Pyton Portfolio',
  description: 'Professional 3D artist and graphic designer portfolio showcasing expertise in low-poly modeling, texture baking, dieline creation, and POS materials design. Explore innovative projects blending technical skill and creative vision across branding, packaging, and digital visualization.',
  email: 'anton.pilipovich@gmail.com',
  social: [
    { label: 'Behance', icon: 'behance', size: 21, url: 'https://www.behance.net/antonpilip2817' },
    { label: 'LinkedIn', icon: 'linkedin', size: 15, url: 'http://www.linkedin.com/in/pyt0n' },
    { label: 'Email', icon: 'email', size: 17, url: 'mailto:anton.pilipovich@gmail.com' },
  ] as const,
};

/** Путь внутри сайта с учётом базового пути /portfolio/ */
export const url = (p = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${p.replace(/^\//, '')}`;

type Media = { sameAs?: string; width: number; height: number; animated?: boolean; files?: [number, string][]; video?: string; poster?: string; og?: string };

export function media(id: string): Media {
  const all = live('media', raw) as unknown as Record<string, Media>;
  const m = all[id]?.sameAs ? all[all[id].sameAs!] : all[id];
  if (!m) throw new Error(`Нет медиафайла «${id}» в src/data/media.json. Положите оригинал и запустите npm run media.`);
  return m;
}

type Project = CollectionEntry<'projects'>;
export async function projects(): Promise<Project[]> {
  if (!EDIT) return getCollection('projects');
  const { project } = await import('../content.config');
  return fs.readdirSync('src/data/projects').filter((f) => f.endsWith('.json'))
    .map((f) => ({ id: f.slice(0, -5), data: project.parse(live(`projects/${f.slice(0, -5)}`, null)) }) as Project);
}

export async function section(name: 'graphic' | '3d') {
  const order = (p: Project) => [p.data, p.data.alsoIn].find((s) => s?.section === name)?.order;
  return (await projects()).filter((p) => order(p) !== undefined).sort((a, b) => order(a)! - order(b)!);
}
