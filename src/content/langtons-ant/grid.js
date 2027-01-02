// Only allocate blocks that differ from the repeating map. Each row mask
// lets a sparse trail skip empty cells without a Map entry per square.
const side = 32;
const key = (x, y) => x + ',' + y;

export class Grid {
	blocks = new Map();
	size = 0;

	get(x, y) {
		const block = this.blocks.get(key(Math.floor(x / side), Math.floor(y / side)));
		return block?.data[(y & 31) * side + (x & 31)] ?? 0;
	}

	// Zero restores the initial color. Other values are palette indices + 1.
	set(x, y, value) {
		const bx = Math.floor(x / side), by = Math.floor(y / side);
		const id = key(bx, by);
		let block = this.blocks.get(id);
		if (!block) {
			if (!value) return;
			block = { x: bx * side, y: by * side, data: new Uint8Array(side * side),
				rows: new Uint32Array(side), count: 0 };
			this.blocks.set(id, block);
		}
		const row = y & 31, col = x & 31;
		const i = row * side + col;
		const delta = Number(!!value) - Number(!!block.data[i]);
		block.data[i] = value;
		if (value) block.rows[row] |= 1 << col;
		else block.rows[row] &= ~(1 << col);
		this.size += delta;
		block.count += delta;
		if (!block.count) this.blocks.delete(id);
	}

	forEach(visit, left = -Infinity, top = -Infinity, right = Infinity, bottom = Infinity) {
		for (const { x, y, data, rows } of this.blocks.values()) {
			if (x > right || y > bottom || x + side <= left || y + side <= top) continue;
			for (let row = 0; row < side; row++) {
				if (y + row < top || y + row > bottom) continue;
				// Extract the lowest set bit, including column 31.
				for (let bits = rows[row]; bits; bits &= bits - 1) {
					const col = 31 - Math.clz32(bits & -bits);
					if (x + col >= left && x + col <= right)
						visit(x + col, y + row, data[row * side + col]);
				}
			}
		}
	}
}
