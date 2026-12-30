import { tileFill } from './map.js';

export function drawMap(ctx, world, inks, background, W, H, ox, oy, s, grid) {
	ctx.imageSmoothingEnabled = false;
	if (background.pattern && s >= 1) {
		// Safari can reuse a previous transform when the same pattern stays bound.
		// Move the canvas instead, then restore viewport coordinates for overlays.
		const scale = s / background.pixels;
		ctx.save();
		ctx.transform(scale, 0, 0, scale, ox, oy);
		ctx.fillStyle = background.pattern;
		ctx.fillRect(-ox / scale, -oy / scale, W / scale, H / scale);
		ctx.restore();
	} else {
		ctx.fillStyle = background.color;
		ctx.fillRect(0, 0, W, H);
	}
	if (grid && s >= 4) {
		ctx.strokeStyle = s >= 12 ? '#bbc9c2aa' : '#bbc9c252';
		ctx.lineWidth = 0.65;
		ctx.beginPath();
		for (let x = ox + Math.ceil(-ox / s) * s; x <= W; x += s) {
			ctx.moveTo(x, 0);
			ctx.lineTo(x, H);
		}
		for (let y = oy + Math.ceil(-oy / s) * s; y <= H; y += s) {
			ctx.moveTo(0, y);
			ctx.lineTo(W, y);
		}
		ctx.stroke();
	}
	if (world.staircase) {
		drawStaircase(ctx, world, inks, H, ox, oy, s);
		return;
	}
	const size = grid ? s + (s < 3 ? 0.15 : 0) : Math.max(1, s);
	for (const { x, y, color } of world.cells.values()) {
		ctx.fillStyle = inks[color];
		const px = ox + x * s,
			py = oy + y * s;
		if (px + s < 0 || px > W || py + s < 0 || py > H) continue;
		ctx.fillRect(px, py, size, size);
	}
}

// The classic checkerboard trail has two changed cells per row. Clip by
// visible row even when inspecting a small part of a very long trail.
function drawStaircase(ctx, world, inks, H, ox, oy, s) {
	const { n, staircase: dx } = world;
	if (!n) return;
	if (s < 1) {
		ctx.strokeStyle = inks.black;
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.moveTo(ox + s / 2, oy + s / 2);
		ctx.lineTo(ox + (world.x + 0.5) * s, oy + (world.y + 0.5) * s);
		ctx.stroke();
		return;
	}
	const first = Math.max(0, Math.floor((oy - H) / s));
	const end = Math.min(Math.ceil(n / 2), Math.ceil(oy / s) + 1);
	for (let row = first; row < end; row++) {
		const y = oy - row * s;
		ctx.fillStyle = dx === 1 ? inks.black : inks.white;
		ctx.fillRect(ox + dx * row * s, y, s, s);
		if (row * 2 + 1 < n) {
			ctx.fillStyle = dx === 1 ? inks.white : inks.black;
			ctx.fillRect(ox + dx * (row + 1) * s, y, s, s);
		}
	}
}

// Bound memory even when the trail spans millions of cells. Use whole pixels
// per cell when possible, and show the complete trail regardless of pan/zoom.
export function patternPNG(world, tile, inks) {
	const cols = Math.max(9, world.maxX - world.minX + 7);
	const rows = Math.max(9, world.maxY - world.minY + 7);
	const fit = 2048 / Math.max(cols, rows);
	const scale = fit >= 1 ? Math.floor(fit) : fit;
	const canvas = document.createElement('canvas');
	canvas.width = Math.ceil(cols * scale);
	canvas.height = Math.ceil(rows * scale);
	const ctx = canvas.getContext('2d');
	const ox = Math.round((cols - world.minX - world.maxX - 1) * scale / 2);
	const oy = Math.round((rows - world.minY - world.maxY - 1) * scale / 2);
	const background = tileFill(ctx, tile, inks, Math.ceil(scale));
	drawMap(ctx, world, inks, background, canvas.width, canvas.height, ox, oy, scale, false);
	return new Promise((resolve, reject) => {
		canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png');
	});
}
