// The order of these codes is part of the v1 link format.
export const colors = ['white', 'black', 'red', 'yellow', 'blue', 'green'];
export const speeds = ['auto', '2', '20', '200', '2000', '20000', 'max'];
export const actionLimit = 10;
const actions = ['R', 'L', 'U', ...colors];
for (const move of ['M', 'B']) {
	for (let i = 1; i <= 10; i++) actions.push(i === 1 ? move : move + i);
}
const bands = ['check', 'rows', 'columns', 'diagonal'];
const patterns = ['default', 'solid', ...bands, 'custom'];
const linkLimit = 4000;

export function blankMap() {
	return {
		pattern: 'default', base: 'white', accent: 'black',
		widths: { check: 1, rows: 1, columns: 1, diagonal: 2 },
		custom: Array.from({ length: 4 }, () => Array(4).fill('white')),
	};
}

function check(ok) {
	if (!ok) throw new Error('Invalid experiment settings');
}

function checkSettings({ map, speed, limit }) {
	check(speeds.includes(speed) && Number.isSafeInteger(limit) && limit > 0);
	check(patterns.includes(map.pattern) && colors.includes(map.base) && colors.includes(map.accent));
	check(bands.every(key => [1, 2, 3, 4].includes(map.widths[key])));
	check(Array.isArray(map.custom) && map.custom.length === 4 && map.custom.every(row =>
		Array.isArray(row) && row.length === 4 && row.every(color => colors.includes(color))));
}

// One digit for the cell color, one base-36 character per action. Keep empty
// branches, repeated colors and their order: all three affect the simulation.
function packRows(rows) {
	return rows.map(({ color, actions: list }) =>
		colors.indexOf(color) + list.map(a => actions.indexOf(a).toString(36)).join('')
	).join('-');
}

function unpackRows(value) {
	check(typeof value === 'string' && /^[0-9a-z-]+$/.test(value));
	return value.split('-').map(row => {
		const color = colors[row[0]];
		const list = Array.from(row.slice(1), code => actions[parseInt(code, 36)]);
		check(color && list.length <= actionLimit && list.every(Boolean));
		return { color, actions: list };
	});
}

// Only send the active map. Never put a previous drawing or program in a link.
function packMap({ pattern, base, accent, widths, custom }) {
	const code = String(patterns.indexOf(pattern));
	if (pattern === 'default') return code;
	if (pattern === 'custom') return code + custom.flat().map(c => colors.indexOf(c)).join('');
	if (pattern === 'solid') return code + colors.indexOf(base);
	return code + colors.indexOf(base) + colors.indexOf(accent) + widths[pattern];
}

function unpackMap(value) {
	check(/^[0-6]{1,17}$/.test(value));
	const map = blankMap();
	map.pattern = patterns[value[0]];
	if (map.pattern === 'custom') {
		for (let i = 0; i < 16; i++) map.custom[i >> 2][i % 4] = colors[value[i + 1]];
	} else if (map.pattern !== 'default') {
		map.base = colors[value[1]];
		if (bands.includes(map.pattern)) {
			map.accent = colors[value[2]];
			map.widths[map.pattern] = Number(value[3]);
		}
	}
	check(packMap(map) === value);
	return map;
}

export function shareCode({ map, rows, speed, limit }, steps) {
	return ['1', packMap(map), packRows(rows), speed, steps || limit].join('.');
}

export function readShare(code) {
	check(code.length <= linkLimit);
	const [version, map, rows, speed, limit, extra] = code.split('.');
	check(version === '1' && extra === undefined && /^[1-9]\d*$/.test(limit));
	const setup = { map: unpackMap(map), rows: unpackRows(rows), speed, limit: Number(limit) };
	checkSettings(setup);
	return setup;
}

export function shareURL(location, setup, steps) {
	const url = new URL(location.pathname, location.origin);
	url.searchParams.set('c', shareCode(setup, steps));
	url.hash = 'experiment';
	return url.href.length <= linkLimit ? url.href : null;
}
