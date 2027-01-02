import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../src/content/', import.meta.url);

test('every content folder pairs a page with its catalog metadata', () => {
	for (const entry of readdirSync(root, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const files = readdirSync(new URL(entry.name + '/', root));
		for (const required of ['metadata.json', 'index.astro']) {
			assert.ok(files.includes(required), `Missing src/content/${entry.name}/${required}`);
		}
	}
});

test('the ant article editor can resolve every editable field to one file', () => {
	const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
	const { title, summary } = json('exploring-langtons-ant/metadata.json');
	const copy = json('exploring-langtons-ant/content.json');
	const tips = json('langtons-ant/copy.json');
	const keys = ['title', 'summary', ...Object.keys(copy), ...Object.keys(tips)];
	assert.equal(new Set(keys).size, keys.length);
	for (const value of [title, summary, ...Object.values(copy), ...Object.values(tips)]) {
		assert.ok(typeof value === 'string' && value.trim());
	}
});
