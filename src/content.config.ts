import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// оформление из редактора; размеры в пикселях для большого экрана (см. src/lib/style.js)
export const style = z.object({
  font: z.string().regex(/^[\p{L}\p{N} _-]+$/u), size: z.number().min(6).max(300), line: z.number().min(.2).max(5), color: z.string().regex(/^#[0-9a-f]{6}$/i),
  weight: z.number().min(100).max(900), align: z.enum(['left', 'center', 'right', 'justify']), top: z.number().min(0).max(1000), bottom: z.number().min(0).max(1000),
}).partial().strict();
const styles = z.record(z.string(), style).optional(); // роль текста -> оформление

const image = z.object({ src: z.string(), alt: z.string().optional(), caption: z.string().optional() });

// space: отступ под блоком в пикселях
const space = z.number().default(32);
const simple = [
  z.object({ type: z.literal('image'), ...image.shape, styles, width: z.number().min(10).max(100).optional(), space }), // width: % ширины
  z.object({ type: z.literal('grid'), columns: z.number().int().min(1).max(8).default(2), gap: z.number().default(8), images: z.array(image), styles, space }),
  z.object({ type: z.literal('text'), text: z.string(), styles, space }), // Markdown
  z.object({ type: z.literal('video'), src: z.string(), autoplay: z.boolean().default(false), caption: z.string().optional(), styles, space }),
  z.object({ type: z.literal('model'), src: z.string(), shader: z.enum(['cel']).optional(), alt: z.string().optional(), poster: z.string().optional(), ratio: z.number().default(1), background: z.string().optional(), caption: z.string().optional(), styles, space }), // ratio: ширина / высота блока, background: CSS-фон (оба для shader cel)
  z.object({ type: z.literal('links'), items: z.array(z.object({ label: z.string(), url: z.url().optional(), icon: z.enum(['etsy', 'artstation', 'behance', 'linkedin']).optional() })), styles, space }),
] as const;
const block = z.discriminatedUnion('type', [
  ...simple,
  // колонки рядом; width - доля ширины
  z.object({ type: z.literal('columns'), gap: z.number().default(8), columns: z.array(z.object({ width: z.number().default(1), blocks: z.array(z.discriminatedUnion('type', simple)) })), space }),
]);

export const project = z.object({
  title: z.string(),
  subtitle: z.string().default(''),
  intro: z.string().optional(), // текст под заголовком
  description: z.string().optional(), // для поисковиков и соцсетей
  section: z.enum(['graphic', '3d']),
  order: z.number(),
  alsoIn: z.object({ section: z.enum(['graphic', '3d']), order: z.number() }).optional(), // та же страница ещё и во втором разделе
  draft: z.boolean().default(false), // true: обложка видна, страницы ещё нет
  cover: z.string(),
  coverHover: z.string().optional(),
  imageLabel: z.string().default('image'), // «Viking Axe, render 3»
  masthead: z.object({ video: z.string().optional(), image: z.string().optional(), title: z.string(), text: z.string().default(''), fixed: z.boolean().default(false) }).optional(),
  styles,
  blocks: z.array(block),
});

const projects = defineCollection({ loader: glob({ pattern: '*.json', base: './src/data/projects' }), schema: project });

// общее оформление (theme.json) и постоянные надписи (site.json): проверяются при сохранении в редакторе
export const theme = z.object({
  fonts: z.array(z.object({ name: style.shape.font.unwrap(), file: z.string().regex(/^fonts\/[\w.-]+$/) })),
  roles: z.record(z.string(), style), layout: z.record(z.string(), z.number().min(0).max(1000)),
});
export const site = z.object({ name: z.string(), nav: z.record(z.string(), z.string()), footer: z.string(), contact: z.record(z.string(), z.string()) });

export const collections = { projects };
