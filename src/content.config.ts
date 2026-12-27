import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content/projects',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string(),
    summary: z.string(),
    lang: z.enum(['es', 'en']),
    slug: z.string(),
    translationSlug: z.string(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    readingTime: z.string(),
    featured: z.boolean().default(false),
    repoUrl: z.string().url(),
    archDocsUrl: z.string().url(),
    stack: z.array(z.string()),
    highlights: z.array(z.string()),
    seoDescription: z.string(),
    keywords: z.array(z.string()),
  }),
});

export const collections = { projects };
