// Each color has its own turn in the cycle, independent of the other colors.
export class RuleBook {
	rows = [];
	byColor = new Map();

	constructor(rows = []) {
		for (const row of rows) this.append(row);
	}

	append(row) {
		const index = this.rows.push(row) - 1;
		if (!this.byColor.has(row.color)) this.byColor.set(row.color, []);
		this.byColor.get(row.color).push(index);
	}

	next(color, visits) {
		const indices = this.byColor.get(color);
		return indices?.[visits[color] % indices.length];
	}
}
