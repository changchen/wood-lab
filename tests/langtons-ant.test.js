import { Simulation } from '../src/content/langtons-ant/simulation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkerDirection, classic, sixColors } from '../src/content/langtons-ant/programs.js';
import { drawMap } from '../src/content/langtons-ant/drawing.js';
import {
	blankMap, colors, readShare, shareCode, shareURL,
} from '../src/content/langtons-ant/config.js';
import { makeTile, initialColor } from '../src/content/langtons-ant/map.js';
import { RuleBook } from '../src/content/langtons-ant/rules.js';

const rows = [
	{ color: 'white', actions: ['R', 'red', 'M10', 'L', 'B3', 'green'] },
	{ color: 'red', actions: ['U', 'B', 'yellow', 'blue', 'white', 'black'] },
	{ color: 'white', actions: [] },
];
const setup = { map: blankMap(), rows, speed: 'max', limit: Number.MAX_SAFE_INTEGER };
const url = new URL('https://example.org/wood-lab/langtons-ant/?other=test#discovery');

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

test('only the unit checkerboard with classic rules uses the compact trail', () => {
	const check = makeTile('check', 'white', 'black', 1);
	assert.equal(checkerDirection(check, classic()), 1);
	assert.equal(checkerDirection(makeTile('check', 'black', 'white', 1), classic()), -1);
	for (const pattern of ['solid', 'rows', 'columns', 'check']) {
		assert.equal(checkerDirection(makeTile(pattern, 'white', 'black', pattern === 'check' ? 2 : 1), classic()), 0);
	}
	const jump = classic();
	jump[0].actions[2] = 'M2';
	assert.equal(checkerDirection(check, jump), 0);
	assert.equal(checkerDirection(check, sixColors()), 0);
});

test('compact checkerboard paints exactly the cells visited by the classic ant', () => {
	for (const [base, accent] of [['white', 'black'], ['black', 'white']]) {
		const tile = makeTile('check', base, accent, 1);
		const staircase = checkerDirection(tile, classic());
		const expected = [];
		let x = 0, y = 0, dx = 0, dy = -1;
		for (let n = 0; n < 32; n++) {
			const actual = [];
			const ctx = { fillRect(px, py) { actual.push([px / 8 - 16, py / 8 - 16, this.fillStyle]); } };
			drawMap(ctx, { staircase, n, x, y }, { black: 'black', white: 'white' },
				{ color: 'background' }, 264, 264, 128, 128, 8, false);
			assert.deepEqual(actual.slice(1), expected);
			const white = initialColor(tile, x, y) === 'white';
			expected.push([x, y, white ? 'black' : 'white']);
			[dx, dy] = white ? [-dy, dx] : [dy, -dx];
			x += dx;
			y += dy;
		}
	}
});

test('a long checkerboard trail needs no subpixel tiling or per-step drawing', () => {
	const calls = [];
	const ctx = {
		fillRect() { calls.push(this.fillStyle); },
		beginPath() {}, moveTo() {}, lineTo() {}, stroke() { calls.push('line'); },
	};
	const world = { staircase: 1, n: 20_000_000, x: 10_000_000, y: -10_000_000 };
	drawMap(ctx, world, { black: 'black' }, { pattern: {}, color: 'mean' }, 500, 500, 0, 500, 0.00005, true);
	assert.deepEqual(calls, ['mean', 'line']);
});

test('zooming back into a long checkerboard trail restores the visible cells', () => {
	const cells = [];
	const ctx = {
		fillRect(x, y) {
			if (y >= 0 && y < 16) cells.push([x, y, this.fillStyle]);
		},
	};
	const world = { staircase: 1, n: 20_000_000, x: 10_000_000, y: -10_000_000 };
	drawMap(ctx, world, { black: 'black', white: 'white' }, { color: 'mean' },
		32, 16, -40_000_000, 40_000_008, 8, false);
	assert.deepEqual(cells, [
		[0, 0, 'mean'], [0, 8, 'black'], [8, 8, 'white'], [8, 0, 'black'], [16, 0, 'white'],
	]);
});

test('overview clips the ordinary grid, uses a single upload and clears old pixels on pan', () => {
	const world = new Simulation({
		map: blankMap(), rows: [{ color: 'white', actions: ['black', 'R', 'M2', 'L'] }],
	});
	world.advance(100000);
	const inks = Object.fromEntries(colors.map(c => [c, c === 'black' ? '#112233' : '#ffffff']));
	let image, uploads = 0, allocations = 0;
	const pen = {
		createImageData(w, h) {
			allocations++;
			return { data: new Uint8ClampedArray(w * h * 4) };
		},
		putImageData(data) { image = data; },
	};
	const ctx = {
		canvas: { ownerDocument: { createElement: () => ({ getContext: () => pen }) } },
		fillRect() {}, drawImage() { uploads++; },
	};
	const draw = ox => drawMap(ctx, world, inks, { color: inks.white }, 4, 2, ox, 0, 0.5, true);
	draw(0);
	assert.deepEqual([...image.data.slice(0, 4)], [17, 34, 51, 255]);
	assert.equal(image.data[15], 255);
	draw(4);
	assert.ok(image.data.every(v => v === 0));
	assert.equal(allocations, 1);
	assert.equal(uploads, 2);
	assert.equal(world.changed, 100000);
});

test('the six published challenges keep their original v1 configurations', async () => {
	const { examples } = await import('../src/content/langtons-ant/examples.js');
	const published = {
		map: '1.2011.0049-1139.auto.100',
		rule: '1.0.0049-1039.auto.100',
		color: '1.0.0059-2069-3179-4089-5149-1139.auto.20000',
		draw: '1.61000010000100001.0049-1139.auto.20000',
		jump: '1.2011.004a-113a.auto.100',
		alternate: '1.0.0049-0149-1139.auto.100',
	};
	assert.deepEqual(examples.map(({ key }) => key), Object.keys(published));
	for (const { key, code } of examples) {
		assert.equal(code, published[key]);
		const ant = new Simulation(readShare(code));
		assert.equal(ant.advance(1), null);
		assert.equal(ant.n, 1);
	}
});
