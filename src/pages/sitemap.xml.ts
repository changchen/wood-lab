import type { APIRoute } from 'astro';
import { publishedItems } from '../lib/content';
import { home } from '../site';

export const GET: APIRoute = async ({ site }) => {
	const paths = new Set([home]);
	for (const { id, data } of await publishedItems()) {
		paths.add(home + id + '/');
		paths.add(home + data.type + '/');
		for (const tag of data.tags) paths.add(home + 'tags/' + tag + '/');
	}

	// All content and tag slugs are validated as lowercase ASCII, digits and hyphens.
	const urls = Array.from(paths, path => `  <url><loc>${new URL(path, site).href}</loc></url>`);
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
