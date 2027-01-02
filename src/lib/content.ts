import { getCollection } from 'astro:content';
import { types } from './catalog';

export async function publishedItems() {
	const items = await getCollection('items', ({ data }) => data.status === 'published');
	return items.sort((a, b) =>
		b.data.published.localeCompare(a.data.published) ||
		types.indexOf(a.data.type) - types.indexOf(b.data.type) ||
		a.id.localeCompare(b.id)
	);
}
