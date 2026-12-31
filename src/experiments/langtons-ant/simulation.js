import { colors } from './config.js';
import { Grid } from './grid.js';
import { initialColor, tileFor } from './map.js';
import { checkerDirection } from './programs.js';
import { RuleBook } from './rules.js';

const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const isMove = a => a[0] === 'M' || a[0] === 'B';
export const distance = a => Number(a.slice(1)) || 1;

// Bound both sparse allocation (36 MiB of typed arrays) and dense redraw
// work. Check between complete rules so a multi-action step stays atomic.
const defaultBudget = { blocks: 32768, cells: 2_000_000 };

export class Simulation {
	x = 0;
	y = 0;
	d = 0;
	n = 0;
	minX = 0;
	maxX = 0;
	minY = 0;
	maxY = 0;
	activeBranch = null;
	visits = Object.fromEntries(colors.map(c => [c, 0]));
	cells = new Grid();

	constructor({ map, rows, limit = Number.MAX_SAFE_INTEGER }, budget = {}) {
		this.tile = structuredClone(tileFor(map));
		this.rules = new RuleBook(structuredClone(rows));
		this.limit = limit;
		this.budget = { ...defaultBudget, ...budget };
		this.staircase = checkerDirection(this.tile, rows);
	}

	get changed() {
		return this.staircase ? this.n : this.cells.size;
	}

	colorAt(x, y) {
		if (this.staircase) {
			const row = -y, col = x * this.staircase - row;
			if (row >= 0 && (col === 0 || col === 1) && 2 * row + col < this.n)
				return (col === 0) === (this.staircase === 1) ? 'black' : 'white';
		} else {
			const value = this.cells.get(x, y);
			if (value) return colors[value - 1];
		}
		return initialColor(this.tile, x, y);
	}

	get atCapacity() {
		return this.cells.blocks.size >= this.budget.blocks || this.cells.size >= this.budget.cells;
	}

	get reason() {
		if (this.n >= this.limit) return 'limit';
		const c = this.colorAt(this.x, this.y);
		const index = this.rules.next(c, this.visits);
		if (index === undefined) return 'missing';
		if (!this.rules.rows[index].actions.length) return 'empty';
		if (this.atCapacity) return 'resource';
		return null;
	}

	advance(steps) {
		if (!Number.isSafeInteger(steps) || steps < 0) throw new RangeError('Invalid step count');
		const batch = Math.min(steps, this.limit - this.n);
		for (let i = 0; i < batch; i++) {
			if (this.atCapacity) break;
			const c = this.colorAt(this.x, this.y);
			const index = this.rules.next(c, this.visits);
			const rule = this.rules.rows[index];
			if (!rule?.actions.length) break;
			for (const a of rule.actions) this.action(a);
			this.visits[c] = (this.visits[c] + 1) % this.rules.byColor.get(c).length;
			this.activeBranch = index;
			this.n++;
		}
		return this.reason;
	}

	action(a) {
		if (a === 'R') this.d = (this.d + 1) % 4;
		else if (a === 'L') this.d = (this.d + 3) % 4;
		else if (a === 'U') this.d = (this.d + 2) % 4;
		else if (isMove(a)) {
			const s = (a[0] === 'M' ? 1 : -1) * distance(a);
			this.x += s * dirs[this.d][0];
			this.y += s * dirs[this.d][1];
			this.minX = Math.min(this.minX, this.x);
			this.maxX = Math.max(this.maxX, this.x);
			this.minY = Math.min(this.minY, this.y);
			this.maxY = Math.max(this.maxY, this.y);
		} else if (!this.staircase) {
			const original = initialColor(this.tile, this.x, this.y);
			this.cells.set(this.x, this.y, a === original ? 0 : colors.indexOf(a) + 1);
		}
	}
}
