// Keep the first turns slow, then accelerate independently of move distance.
const stages = [[12, 2], [50, 7], [200, 25], [1000, 100], [5000, 500], [12000, 1600], [50000, 20000]];
export function targetRate(speed, n) {
	if (speed === 'max') return Infinity;
	if (speed !== 'auto') return Number(speed);
	if (n < stages[0][0]) return stages[0][1];
	for (let i = 1; i < stages.length; i++) {
		const [end, to] = stages[i];
		if (n < end) {
			const [start, from] = stages[i - 1];
			return from + (to - from) * (n - start) / (end - start);
		}
	}
	return Infinity;
}

// One outstanding callback, whether paced by the display or running Max.
export class Playback {
	playing = false;
	rate = 0;
	reason = null;

	constructor(render, reveal, clock = globalThis) {
		this.render = render;
		this.reveal = reveal;
		this.clock = clock;
	}

	stop(reason = 'paused') {
		this.cancel?.();
		this.cancel = null;
		this.playing = false;
		this.reason = reason;
	}

	start(world, speed) {
		this.stop(world.reason);
		if (this.reason) return;
		this.playing = true;
		this.rate = 0;
		const { clock } = this;
		const { performance } = clock;
		let last = performance.now(), sampled = last, painted = last;
		let count = world.n, carry = 0;

		const schedule = () => {
			if (targetRate(speed, world.n) === Infinity) {
				const timer = clock.setTimeout(tick, 0);
				this.cancel = () => clock.clearTimeout(timer);
			} else {
				const frame = clock.requestAnimationFrame(tick);
				this.cancel = () => clock.cancelAnimationFrame(frame);
			}
		};

		const tick = () => {
			this.cancel = null;
			const now = performance.now();
			const rate = targetRate(speed, world.n);
			const fast = rate === Infinity;
			if (!fast) carry += Math.min(120, now - last) * rate / 1000;
			last = now;
			// Also bound a turn on browsers with a coarse or frozen clock.
			let remaining = fast ? 65536 : Math.floor(carry);
			if (!fast) carry -= remaining;
			const before = world.n;
			while (remaining > 0) {
				const batch = Math.min(256, remaining);
				const reason = world.advance(batch);
				if (reason) {
					this.stop(reason);
					break;
				}
				remaining -= batch;
				if (performance.now() - now >= 6) break;
			}
			const elapsed = now - sampled;
			if (elapsed >= 250 && world.n !== count) {
				this.rate = Math.round((world.n - count) * 1000 / elapsed);
				sampled = now;
				count = world.n;
			}
			if (!this.playing || (world.n !== before && (!fast || now - painted >= 100))) {
				this.render();
				painted = performance.now();
			}
			if (this.playing) schedule();
			else this.reveal();
		};

		schedule();
		this.render();
	}
}
