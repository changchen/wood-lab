import test from 'node:test';
import assert from 'node:assert/strict';
import { blankMap, colors, readShare, shareCode } from '../src/experiments/langtons-ant/config.js';
import { classic, sixColors } from '../src/experiments/langtons-ant/programs.js';
import { Simulation } from '../src/experiments/langtons-ant/simulation.js';
import { Grid } from '../src/experiments/langtons-ant/grid.js';

const paper = blankMap();
const board = { ...paper, pattern: 'check' };
const state = w => [w.n, w.x, w.y, w.d, w.changed, w.colorAt(0, 0)];

test('classic milestones, pause, raise limit, and restore a shared observation', () => {
	const setup = { map: paper, rows: classic(), limit: 4, speed: 'auto' };
	const w = new Simulation(setup);
	assert.equal(w.advance(1000), 'limit');
	assert.deepEqual(state(w), [4, 0, 0, 0, 4, 'black']);
	w.limit = 20000;
	assert.equal(w.advance(1), null);
	assert.deepEqual(state(w), [5, -1, 0, 3, 3, 'white']);
	const replay = new Simulation(readShare(shareCode({ ...setup, limit: 20000 }, w.n)));
	assert.equal(replay.advance(1000), 'limit');
	assert.deepEqual(state(replay), state(w));
	w.advance(20000);
	assert.deepEqual(state(w), [20000, -210, 184, 0, 1872, 'black']);
});

test('six-color origin first returns to white on step 45', () => {
	const w = new Simulation({ map: paper, rows: sixColors() });
	for (let n = 1; n < 45; n++) {
		w.advance(1);
		assert.notEqual(w.colorAt(0, 0), 'white');
	}
	w.advance(1);
	assert.equal(w.colorAt(0, 0), 'white');
});

test('all 64 six-color programs match an independent reference after 20K steps', () => {
	const palette = ['white', 'red', 'yellow', 'blue', 'green', 'black'];
	for (let mask = 0; mask < 64; mask++) {
		const rows = sixColors();
		rows.forEach((r, i) => { r.actions[0] = mask & (1 << i) ? 'R' : 'L'; });
		const w = new Simulation({ map: paper, rows, limit: 20000 });
		for (let n = 0; n < 20000; n += 256) w.advance(256);
		assert.equal(w.reason, 'limit');
		let x = 0, y = 0, dx = 0, dy = -1;
		const cells = new Map();
		for (let n = 0; n < 20000; n++) {
			const key = x + ',' + y, color = cells.get(key) ?? 0;
			[dx, dy] = mask & (1 << color) ? [-dy, dx] : [dy, -dx];
			if (color === 5) cells.delete(key);
			else cells.set(key, color + 1);
			x += dx;
			y += dy;
		}
		assert.deepEqual([w.n, w.x, w.y, w.d, w.changed], [20000, x, y, dx ? 2 - dx : 1 + dy, cells.size]);
		let seen = 0;
		w.cells.forEach((x, y, value) => {
			assert.equal(colors[value - 1], palette[cells.get(x + ',' + y)]);
			seen++;
		});
		assert.equal(seen, cells.size);
	}
});

test('opposite checkerboard rule orders give the same compact, readable map', () => {
	for (const map of [board, { ...board, base: 'black', accent: 'white' }]) {
		const a = new Simulation({ map, rows: classic() });
		const b = new Simulation({ map, rows: classic().reverse() });
		// An extra unreachable row routes the same walk through the ordinary grid.
		const ref = new Simulation({ map, rows: [...classic(), { color: 'red', actions: [] }] });
		for (let i = 0; i < 5000; i++) {
			const { x, y } = ref;
			for (const w of [a, b, ref]) w.advance(1);
			for (const w of [a, b]) {
				assert.deepEqual(state(w), state(ref));
				assert.equal(w.colorAt(x, y), ref.colorAt(x, y));
				assert.equal(w.colorAt(w.x, w.y), ref.colorAt(w.x, w.y));
				assert.equal(w.cells.blocks.size, 0);
			}
		}
	}
});

test('multiple paints, jumps and same-color rule order are independent of batch size', () => {
	const rows = [{ color: 'white', actions: ['black', 'M10', 'red', 'B10', 'white'] },
		{ color: 'white', actions: ['R', 'M2', 'U'] }];
	const a = new Simulation({ map: paper, rows }), b = new Simulation({ map: paper, rows });
	a.advance(1);
	assert.equal(a.colorAt(0, -10), 'red');
	assert.equal(a.colorAt(0, -5), 'white');
	assert.equal(a.changed, 1);
	a.advance(1);
	assert.deepEqual(state(a), [2, 2, 0, 3, 1, 'white']);
	b.advance(2);
	assert.deepEqual(a, b);
});

test('budget stops between steps and preserves the whole last rule for inspection', () => {
	const rows = [{ color: 'white', actions: ['black', 'M2', 'red', 'M'] }];
	for (const budget of [{ cells: 1 }, { blocks: 1 }]) {
		const w = new Simulation({ map: paper, rows }, budget);
		assert.equal(w.advance(500), 'resource');
		assert.deepEqual(state(w), [1, 0, -3, 0, 2, 'black']);
		assert.equal(w.colorAt(0, -2), 'red');
		assert.equal(w.advance(1), 'resource');
		assert.equal(w.n, 1);
	}
});

test('missing and empty rules have distinct stop reasons', () => {
	const w = new Simulation({ map: paper, rows: [{ color: 'white', actions: ['red'] }] });
	assert.equal(w.advance(256), 'missing');
	assert.equal(w.n, 1);
	const v = new Simulation({ map: paper, rows: [{ color: 'white', actions: [] }] });
	assert.equal(v.advance(256), 'empty');
	assert.equal(v.n, 0);
});

test('grid releases empty blocks and clips negative and boundary coordinates', () => {
	const grid = new Grid();
	for (const x of [-33, -32, -1, 0, 31, 32]) grid.set(x, -1, 3);
	grid.set(31, -1, 2);
	const visible = [];
	grid.forEach((x, y, c) => visible.push([x, y, c]), -1, -1, 31, 0);
	assert.deepEqual(visible, [[-1, -1, 3], [0, -1, 3], [31, -1, 2]]);
	assert.equal(grid.size, 6);
	for (const x of [-33, -32, -1, 0, 31, 32]) grid.set(x, -1, 0);
	assert.equal(grid.blocks.size, 0);
	assert.equal(grid.size, 0);
});
