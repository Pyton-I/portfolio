import { getCollection, type CollectionEntry } from 'astro:content';
import raw from '../data/media.json';

export const SITE = {
  name: 'Anton Pylypovych',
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
  const all = raw as unknown as Record<string, Media>;
  const m = all[id]?.sameAs ? all[all[id].sameAs!] : all[id];
  if (!m) throw new Error(`Нет медиафайла «${id}» в src/data/media.json. Положите оригинал и запустите npm run media.`);
  return m;
}

export async function section(name: 'graphic' | '3d') {
  const order = (p: CollectionEntry<'projects'>) => [p.data, p.data.alsoIn].find((s) => s?.section === name)?.order;
  return (await getCollection('projects', (p) => order(p) !== undefined)).sort((a, b) => order(a)! - order(b)!);
}
