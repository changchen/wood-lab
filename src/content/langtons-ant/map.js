export function tileFor({ pattern, base, accent, widths, custom }) {
	return makeTile(pattern === 'default' ? 'solid' : pattern, base, accent, widths[pattern], custom);
}

// A finite tile defines the initial color even far outside the visible grid.
export function makeTile(pattern, base, accent, width, custom) {
	if (pattern === 'custom') return custom;
	if (pattern === 'solid') return [[base]];
	const size = 2 * width;
	return Array.from({ length: size }, (_, y) =>
		Array.from({ length: size }, (_, x) => {
			const column = Math.floor(x / width);
			const row = Math.floor(y / width);
			const stripe = {
				check: column + row,
				rows: row,
				columns: column,
				diagonal: Math.floor((x + y) / width),
			}[pattern];
			return stripe % 2 ? accent : base;
		}),
	);
}

export function initialColor(tile, x, y) {
	const wrap = (n, size) => ((n % size) + size) % size;
	const row = tile[wrap(y, tile.length)];
	return row[wrap(x, row.length)];
}

export function mapEditor({ map, names, inks, choice, widthOptions, colorChoice, onChange }) {
	const get = (id) => document.getElementById(id);
	const pattern = get('pattern');
	const base = get('baseColor');
	const accent = get('accentColor');
	const band = get('band');
	const { widths, custom } = map;
	let brush = 'black';

	const setBase = colorChoice(base, map.base, 'Base', update);
	colorChoice(accent, map.accent, 'Accent', update);
	for (const [color, name] of Object.entries(names)) {
		const button = document.createElement('button');
		button.style.backgroundColor = inks[color];
		button.title = name;
		button.setAttribute('aria-label', name + ' brush');
		button.setAttribute('aria-pressed', color === brush);
		button.onclick = () => {
			get('palette').querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', false);
			button.setAttribute('aria-pressed', true);
			brush = color;
		};
		get('palette').append(button);
	}

	function update() {
		if (pattern.value === 'default' && base.value !== 'white') setPattern('solid');
		map.pattern = pattern.value;
		map.base = base.value;
		map.accent = accent.value;
		const mode = pattern.value === 'default' ? 'solid' : pattern.value;
		get('customMap').hidden = mode !== 'custom';
		get('baseLabel').hidden = mode === 'custom';
		get('accentLabel').hidden = get('widthLabel').hidden = mode === 'custom' || mode === 'solid';
		onChange();
	}
	const setWidth = choice(band, 'Width', widthOptions, widths[map.pattern] ?? 1, (value) => {
		widths[pattern.value] = Number(value);
		update();
	});
	const setPattern = choice(pattern, 'Pattern', {
		default: 'Default (white)', solid: 'Solid', check: 'Checkerboard',
		rows: 'Horizontal stripes', columns: 'Vertical stripes',
		diagonal: 'Diagonal stripes', custom: 'Draw your own'
	}, map.pattern, (value) => {
		if (value === 'default') setBase('white');
		if (value in widths) setWidth(widths[value]);
		update();
	});

	function drawCells() {
		get('tile').replaceChildren();
		custom.forEach((row, y) =>
			row.forEach((color, x) => {
				const cell = document.createElement('button');
				function paint(c) {
					row[x] = c;
					cell.style.backgroundColor = inks[c];
					cell.setAttribute('aria-label', `Row ${y + 1}, column ${x + 1}, ${names[c]}`);
				}
				paint(color);
				cell.onclick = () => {
					paint(brush);
					update();
				};
				get('tile').append(cell);
			}),
		);
	}
	get('erase').onclick = () => {
		custom.forEach((row) => row.fill('white'));
		drawCells();
		update();
	};
	drawCells();
	update();
}

// Safari smooths enlarged canvas patterns even with image smoothing disabled.
// Cover the default 52px cells at 2x density, with at most a 1024px tile.
export function tileFill(ctx, tile, inks, pixels = 128) {
	if (tile.length === 1 && tile[0].length === 1) return { color: inks[tile[0][0]] };
	const image = document.createElement('canvas');
	image.width = tile[0].length * pixels;
	image.height = tile.length * pixels;
	const pen = image.getContext('2d');
	tile.forEach((row, y) =>
		row.forEach((color, x) => {
			pen.fillStyle = inks[color];
			pen.fillRect(x * pixels, y * pixels, pixels, pixels);
		}),
	);
	// Below one pixel per cell a repeating texture aliases and can be very
	// expensive to tile. Cache the mean color for that overview instead.
	const rgb = tile.flat().map(color => parseInt(inks[color].slice(1), 16));
	const mean = [16, 8, 0].map(shift =>
		Math.round(rgb.reduce((sum, value) => sum + ((value >> shift) & 255), 0) / rgb.length));
	return { pattern: ctx.createPattern(image, 'repeat'), pixels, color: 'rgb(' + mean.join(',') + ')' };
}
