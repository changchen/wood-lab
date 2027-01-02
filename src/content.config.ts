import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { types } from './lib/catalog';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const reserved = new Set<string>([...types, 'tags', 'experiments', 'index', '404']);

const items = defineCollection({
	loader: glob({
		base: './src/content',
		pattern: '*/metadata.json',
		generateId({ entry }) {
			const id = entry.split('/')[0];
			if (!slug.safeParse(id).success || reserved.has(id)) {
				throw new Error(`Invalid or reserved content path: ${entry}`);
			}
			return id;
		},
	}),
	schema: z.strictObject({
		type: z.enum(types),
		title: z.string().trim().min(1),
		summary: z.string().trim().min(1).optional(),
		tags: z.array(slug).default([]).refine(tags => new Set(tags).size === tags.length, 'Duplicate tag'),
		status: z.enum(['draft', 'published']),
		published: z.iso.date(),
		updated: z.iso.date().optional(),
		version: z.string().trim().min(1).optional(),
	}).refine(item => !item.updated || item.updated >= item.published, 'Revision predates publication'),
});

export const collections = { items };
