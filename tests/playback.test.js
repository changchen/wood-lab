import test from 'node:test';
import assert from 'node:assert/strict';
import { targetRate, Playback } from '../src/experiments/langtons-ant/playback.js';
import { Simulation } from '../src/experiments/langtons-ant/simulation.js';
import { classic } from '../src/experiments/langtons-ant/programs.js';
import { blankMap } from '../src/experiments/langtons-ant/config.js';

function controls() {
	let time = 0, next = null, reveals = 0;
	function queue(fn, type) {
		assert.equal(next, null, 'a second callback was scheduled');
		next = { fn, type };
		return next;
	}
	function cancel(handle) {
		assert.equal(handle, next);
		next = null;
	}
	const clock = {
		performance: { now: () => time },
		requestAnimationFrame: fn => queue(fn, 'frame'),
		setTimeout: fn => queue(fn, 'timer'),
		cancelAnimationFrame: cancel,
		clearTimeout: cancel,
	};
	const player = new Playback(() => {}, () => reveals++, clock);
	return {
		player, queued: () => next?.type, reveals: () => reveals,
		tick(ms) {
			time += ms;
			const { fn } = next;
			next = null;
			fn();
		},
	};
}

test('Auto has no distance-dependent spikes and reaches Max at 50K', () => {
	let rate = 0;
	for (let n = 0; n < 50000; n++) {
		const next = targetRate('auto', n);
		assert.ok(next >= rate && next <= 20000);
		rate = next;
	}
	assert.equal(targetRate('auto', 50000), Infinity);
	assert.equal(targetRate('20000', 50000), 20000);
});

test('speed switches, pause and backgrounding leave only the active run scheduled', () => {
	const w = new Simulation({ map: blankMap(), rows: classic(), limit: 20000 });
	const { player, tick, queued, reveals } = controls();
	player.start(w, '20');
	tick(100);
	tick(100);
	tick(100);
	assert.equal(player.rate, 20);
	assert.equal(w.n, 6);
	player.start(w, 'max');
	assert.equal(queued(), 'timer');
	player.stop('hidden');
	assert.equal(queued(), undefined);
	assert.equal(player.reason, 'hidden');
	player.start(w, 'max');
	player.start(w, '2000');
	assert.equal(queued(), 'frame');
	tick(100);
	player.stop();
	assert.equal(w.n, 206);
	assert.equal(queued(), undefined);
	player.start(w, 'max');
	tick(10);
	assert.equal(player.reason, 'limit');
	assert.equal(reveals(), 1);
	assert.equal(queued(), undefined);
	const ref = new Simulation({ map: blankMap(), rows: classic(), limit: 20000 });
	ref.advance(20000);
	assert.deepEqual(w, ref);
});

test('Auto crosses into Max once and a bounded batch yields even with a frozen clock', () => {
	const { player, tick, queued } = controls();
	const w = new Simulation({ map: { ...blankMap(), pattern: 'check' }, rows: classic() });
	w.advance(49999);
	player.start(w, 'auto');
	tick(16);
	assert.equal(queued(), 'timer');
	const n = w.n;
	tick(0);
	assert.ok(w.n > n && w.n - n <= 65536);
	player.stop();
	assert.equal(queued(), undefined);
});

test('protective pause, reset and a new run cannot resume an old callback', () => {
	const { player, tick, queued } = controls();
	const setup = { map: blankMap(), rows: [{ color: 'white', actions: ['black', 'M'] }] };
	const w = new Simulation(setup, { cells: 10 });
	player.start(w, 'max');
	tick(20);
	assert.equal(player.reason, 'resource');
	assert.equal(w.n, 10);
	player.start(w, 'max');
	assert.equal(queued(), undefined);
	const fresh = new Simulation(setup);
	player.start(fresh, '20');
	tick(100);
	assert.equal(fresh.n, 2);
	assert.equal(w.n, 10);
	player.stop();
});
