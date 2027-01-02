import { blankMap, shareCode } from './config.js';
import { classic, sixColors } from './programs.js';

const paper = blankMap();
const board = { ...paper, pattern: 'check' };
const drawing = blankMap();
drawing.pattern = 'custom';
drawing.custom.forEach((row, i) => { row[i] = 'black'; });
const rightOnly = classic();
rightOnly[1].actions[0] = 'R';
const jumps = classic();
for (const rule of jumps) rule.actions[2] = 'M2';
const alternating = classic();
alternating.splice(1, 0, { color: 'white', actions: ['L', 'black', 'M'] });

const challenges = /** @type {const} */ ([
	{ key: 'map', map: board, rows: classic(), limit: 100 },
	{ key: 'rule', map: paper, rows: rightOnly, limit: 100 },
	{ key: 'color', map: paper, rows: sixColors(), limit: 20000 },
	{ key: 'draw', map: drawing, rows: classic(), limit: 20000 },
	{ key: 'jump', map: board, rows: jumps, limit: 100 },
	{ key: 'alternate', map: paper, rows: alternating, limit: 100 },
]);

export const examples = challenges.map(({ key, map, rows, limit }) => ({
	key,
	code: shareCode({ map, rows, limit, speed: 'auto' }, 0),
}));
