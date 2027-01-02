import { tileFill } from './map.js';
import { colors } from './config.js';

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
	if (!world.cells.size) return;
	const bounds = [Math.floor(-ox / s), Math.floor(-oy / s),
		Math.floor((W - ox) / s), Math.floor((H - oy) / s)];
	if (s < 1 || (s < 4 && world.cells.size > 32768)) {
		drawOverview(ctx, world.cells, inks, W, H, ox, oy, s, bounds);
		return;
	}
	const size = grid && s < 3 ? s + 0.15 : s;
	world.cells.forEach((x, y, value) => {
		ctx.fillStyle = inks[colors[value - 1]];
		ctx.fillRect(ox + x * s, oy + y * s, size, size);
	}, ...bounds);
}

// Use one canvas upload instead of issuing a draw call for every tiny cell.
// Reuse the viewport-sized buffer while the camera moves.
const buffers = new WeakMap();
function drawOverview(ctx, cells, inks, W, H, ox, oy, s, bounds) {
	const width = Math.ceil(W), height = Math.ceil(H);
	let buffer = buffers.get(ctx);
	if (!buffer || buffer.width !== width || buffer.height !== height) {
		const canvas = ctx.canvas.ownerDocument.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const pen = canvas.getContext('2d');
		const image = pen.createImageData(width, height);
		const palette = colors.map(c => {
			const rgb = parseInt(inks[c].slice(1), 16);
			return new Uint32Array(new Uint8Array([rgb >> 16, rgb >> 8, rgb, 255]).buffer)[0];
		});
		buffer = { width, height, pen, image, pixels: new Uint32Array(image.data.buffer), palette };
		buffers.set(ctx, buffer);
	}
	const { pen, image, pixels, palette } = buffer;
	pixels.fill(0);
	cells.forEach((x, y, value) => {
		const px = ox + x * s, py = oy + y * s;
		const left = Math.floor(px), top = Math.floor(py);
		const color = palette[value - 1];
		if (s <= 1) {
			if (left >= 0 && top >= 0 && left < width && top < height)
				pixels[top * width + left] = color;
			return;
		}
		const right = Math.min(width, Math.floor(px + s));
		const bottom = Math.min(height, Math.floor(py + s));
		for (let j = Math.max(0, top); j < bottom; j++)
			for (let i = Math.max(0, left); i < right; i++) pixels[j * width + i] = color;
	}, ...bounds);
	pen.putImageData(image, 0, 0);
	ctx.drawImage(pen.canvas, 0, 0);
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
