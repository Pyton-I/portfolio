import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const image = z.object({ src: z.string(), alt: z.string().optional(), caption: z.string().optional() });

// space: отступ под блоком в пикселях
const space = z.number().default(32);
const simple = [
  z.object({ type: z.literal('image'), ...image.shape, width: z.number().min(10).max(100).optional(), space }), // width: % ширины
  z.object({ type: z.literal('grid'), columns: z.number().int().min(1).max(8).default(2), gap: z.number().default(8), images: z.array(image), space }),
  z.object({ type: z.literal('text'), text: z.string(), space }), // Markdown
  z.object({ type: z.literal('video'), src: z.string(), autoplay: z.boolean().default(false), caption: z.string().optional(), space }),
  z.object({ type: z.literal('model'), src: z.string(), shader: z.enum(['cel']).optional(), alt: z.string().optional(), poster: z.string().optional(), ratio: z.number().default(1), background: z.string().optional(), caption: z.string().optional(), space }), // ratio: ширина / высота блока, background: CSS-фон (оба для shader cel)
  z.object({ type: z.literal('links'), items: z.array(z.object({ label: z.string(), url: z.url().optional(), icon: z.enum(['etsy', 'artstation', 'behance', 'linkedin']).optional() })), space }),
] as const;
const block = z.discriminatedUnion('type', [
  ...simple,
  // колонки рядом; width - доля ширины
  z.object({ type: z.literal('columns'), gap: z.number().default(8), columns: z.array(z.object({ width: z.number().default(1), blocks: z.array(z.discriminatedUnion('type', simple)) })), space }),
]);

const projects = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/data/projects' }),
  schema: z.object({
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
    blocks: z.array(block),
  }),
});

export const collections = { projects };
