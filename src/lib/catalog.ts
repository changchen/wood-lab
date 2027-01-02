export const types = ['play', 'write', 'make'] as const;
export type ContentType = typeof types[number];
export const typeNames = { play: 'Play', write: 'Write', make: 'Make' };
const tagNames: Record<string, string> = {
	'artificial-life': '人工生命',
	emergence: '涌现',
};

export function tagName(tag: string) {
	return Object.hasOwn(tagNames, tag) ? tagNames[tag] : tag;
}
