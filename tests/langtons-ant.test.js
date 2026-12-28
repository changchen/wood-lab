import test from 'node:test';
import assert from 'node:assert/strict';
import {
	blankMap, readShare, shareCode, shareURL,
} from '../src/experiments/langtons-ant/config.js';
import { makeTile, initialColor } from '../src/experiments/langtons-ant/map.js';
import { RuleBook } from '../src/experiments/langtons-ant/rules.js';

const rows = [
	{ color: 'white', actions: ['R', 'red', 'M10', 'L', 'B3', 'green'] },
	{ color: 'red', actions: ['U', 'B', 'yellow', 'blue', 'white', 'black'] },
	{ color: 'white', actions: [] },
];
const setup = { map: blankMap(), rows, speed: 'max', limit: Number.MAX_SAFE_INTEGER };
const url = new URL('https://example.org/wood-lab/experiments/langtons-ant/?other=test#discovery');

test('v1 classic link is stable and independent of the host', () => {
	const classic = [
		{ color: 'white', actions: ['R', 'black', 'M'] },
		{ color: 'black', actions: ['L', 'white', 'M'] },
	];
	const config = { map: blankMap(), rows: classic, speed: 'auto', limit: 20000 };
	assert.equal(shareURL(url, config, 0), url.origin + url.pathname + '?c=1.0.0049-1139.auto.20000#experiment');
	assert.deepEqual(readShare('1.0.0049-1139.auto.20000'), config);
});

test('maps round trip with colors, width, direction, distances and rule order intact', () => {
	for (const pattern of ['default', 'solid', 'check', 'rows', 'columns', 'diagonal', 'custom']) {
		const map = blankMap();
		map.pattern = pattern;
		if (pattern !== 'default') map.base = 'blue';
		map.accent = 'yellow';
		if (pattern in map.widths) map.widths[pattern] = 4;
		map.custom[3][2] = 'green';
		const code = shareCode({ ...setup, map }, 73);
		const restored = readShare(code);
		assert.equal(restored.limit, 73);
		assert.equal(restored.speed, 'max');
		assert.deepEqual(restored.rows, rows);
		const book = new RuleBook(restored.rows);
		assert.equal(book.next('white', { white: 1 }), 2);
		assert.equal(restored.map.pattern, pattern);
		const tile = m => makeTile(m.pattern === 'default' ? 'solid' : m.pattern,
			m.base, m.accent, m.widths[m.pattern], m.custom);
		assert.deepEqual(tile(restored.map), tile(map));
		if (pattern === 'custom') assert.equal(initialColor(tile(restored.map), -2, -1), 'green');
		else assert.deepEqual(restored.map.custom, blankMap().custom);
	}
});

test('reopening a link restores its active setup independently of later edits', () => {
	const map = blankMap();
	map.custom[0][0] = 'red';
	map.widths.check = 3;
	const link = new URL(shareURL(url, { ...setup, map }, 0));
	const code = link.searchParams.get('c');
	const first = readShare(code);
	assert.deepEqual(first, setup);
	first.rows[0].actions.pop();
	first.map.pattern = 'check';
	assert.deepEqual(readShare(code), setup);
});

test('invalid and oversized links are rejected without running the simulation', () => {
	for (const code of ['', '2.0.0.auto.1', '1.0.0.auto.0', '1.0.0.auto.9007199254740992',
		'1.0.0.auto.2.1', '1.0.0.fast.1', '1.0.0z.auto.1', '1.0.6.auto.1',
		'1.0.0-.auto.1', '1.0.000000000000.auto.1', '1.60.0.auto.1', '1.2015.0.auto.1',
		'1.06.0.auto.1', '1.0.' + '0-'.repeat(2100) + '0.auto.1']) {
		assert.throws(() => readShare(code), code.slice(0, 40));
	}
	assert.equal(shareURL(url, { ...setup, rows: Array(1000).fill(rows[0]) }, 1), null);
});
