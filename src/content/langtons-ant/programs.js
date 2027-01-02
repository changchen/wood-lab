const presetRows = (spec) => Object.entries(spec).map(([color, actions]) => ({ color, actions }));
export const classic = () => presetRows({ white: ['R', 'black', 'M'], black: ['L', 'white', 'M'] });

// On a unit checkerboard the classic turns alternate forever. The ant
// moves sideways, then up, never revisiting a cell. Only the starting
// direction and step count are needed to reconstruct the painted cells.
export function checkerDirection(tile, rows) {
	if (tile.length !== 2 || rows.length !== 2) return 0;
	// Only the order of rules for the same color affects execution.
	for (const expected of classic()) {
		const row = rows.find(r => r.color === expected.color);
		if (!row || row.actions.length !== expected.actions.length ||
			row.actions.some((action, i) => action !== expected.actions[i])) return 0;
	}
	const [[a, b], [c, d]] = tile;
	if (a !== d || b !== c) return 0;
	if (a === 'white' && b === 'black') return 1;
	if (a === 'black' && b === 'white') return -1;
	return 0;
}

export function sixColors() {
	return presetRows({
		white: ['R', 'red', 'M'],
		red: ['R', 'yellow', 'M'],
		yellow: ['L', 'blue', 'M'],
		blue: ['R', 'green', 'M'],
		green: ['L', 'black', 'M'],
		black: ['L', 'white', 'M'],
	});
}
