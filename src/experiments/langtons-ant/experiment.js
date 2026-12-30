import { classic, sixColors } from './programs.js';
import { RuleBook } from './rules.js';
import { initialColor, mapEditor, tileFill } from './map.js';
import { dragHandle } from './drag.js';
import { actionLimit, blankMap, colors, speeds } from './config.js';
import { drawMap, patternPNG } from './drawing.js';
import { setupSharing } from './sharing.js';

let tile, background;
const $ = (id) => document.getElementById(id),
	fmt = (n) => n.toLocaleString('en-US');
const ACTIONS = {
	R: 'Turn right 90°',
	L: 'Turn left 90°',
	U: 'Turn around 180°',
	M: 'Move forward',
	B: 'Move back',
};
const names = {
	white: 'White',
	black: 'Black',
	red: 'Red',
	yellow: 'Yellow',
	blue: 'Blue',
	green: 'Green',
};
const inks = {
	white: '#fffefa',
	black: '#26322d',
	red: '#df464e',
	yellow: '#f5c435',
	blue: '#397cdc',
	green: '#26a56d',
};
for (const c of colors) ACTIONS[c] = 'Paint ' + c;
// A move without a suffix travels one square.
function isMove(a) {
	return a[0] === 'M' || a[0] === 'B';
}
function distance(a) {
	return Number(a.slice(1)) || 1;
}
function describeAction(a) {
	return isMove(a) ? ACTIONS[a[0]] + ' ' + distance(a) + (distance(a) === 1 ? ' cell' : ' cells') : ACTIONS[a];
}
const dirs = [
	[0, -1],
	[1, 0],
	[0, 1],
	[-1, 0],
];
const limit = $('limit');
const ceiling = Number(limit.getAttribute('aria-valuemax'));
let maxSteps = Number(limit.getAttribute('aria-valuenow'));
let customRules;
const pageSize = 24;
let page = 0;
let rules = new RuleBook(classic()),
	world,
	playing = false,
	frame = 0,
	lastTime = 0,
	carry = 0,
	activeBranch = null;
function fresh() {
	return { visits: Object.fromEntries(colors.map(c => [c, 0])), x: 0, y: 0, d: 0, n: 0, cells: new Map(), minX: 0, maxX: 0, minY: 0, maxY: 0 };
}
function key(x, y) {
	return x + ',' + y;
}
function color(w) {
	return w.cells.get(key(w.x, w.y))?.color ?? initialColor(tile, w.x, w.y);
}
function paint(w, c) {
	const k = key(w.x, w.y);
	if (c === initialColor(tile, w.x, w.y)) w.cells.delete(k);
	else w.cells.set(k, { x: w.x, y: w.y, color: c });
}
function touch(w) {
	w.minX = Math.min(w.minX, w.x);
	w.maxX = Math.max(w.maxX, w.x);
	w.minY = Math.min(w.minY, w.y);
	w.maxY = Math.max(w.maxY, w.y);
}
function action(w, a) {
	if (a === 'R') w.d = (w.d + 1) % 4;
	else if (a === 'L') w.d = (w.d + 3) % 4;
	else if (a === 'U') w.d = (w.d + 2) % 4;
	else if (colors.includes(a)) paint(w, a);
	else if (isMove(a)) {
		const s = (a[0] === 'M' ? 1 : -1) * distance(a);
		w.x += s * dirs[w.d][0];
		w.y += s * dirs[w.d][1];
		touch(w);
	}
}
function nextRule() {
	return rules.rows[rules.next(color(world), world.visits)];
}
function execute(n) {
	const batch = Math.min(n, maxSteps - world.n);
	for (let i = 0; i < batch; i++) {
		const c = color(world);
		const index = rules.next(c, world.visits);
		const rule = rules.rows[index];
		if (!rule?.actions.length) break;
		for (const a of rule.actions) action(world, a);
		world.visits[c] = (world.visits[c] + 1) % rules.byColor.get(c).length;
		world.n++;
		activeBranch = index;
	}
	if (world.n >= maxSteps || !nextRule()?.actions.length) stop();
}
const autoMaxAt = 50_000;
function useMax() {
	const speed = $('speed').value;
	return speed === 'max' || (speed === 'auto' && world.n >= autoMaxAt);
}
function getRate() {
	let v = $('speed').value;
	if (v !== 'auto') return Number(v);
	const n = world.n,
		span = Math.max(world.maxX - world.minX, world.maxY - world.minY);
	if (n < 12) return 2;
	if (n < 50) return 7;
	if (n < 200) return 25;
	if (n < 1000) return Math.max(85, span * 4);
	if (n < 5000) return Math.max(350, span * 8);
	const base = Math.min(1800, Math.max(800, span * 16));
	// Keep the first highway visible before accelerating toward Max.
	const progress = Math.max(0, (n - 12_000) / (autoMaxAt - 12_000));
	return base + (20_000 - base) * progress;
}
let fastRun;
let measuredRate = 0;
const compactRate = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

async function runMax() {
	// Queue work independently of repaint timing, yielding between short batches.
	const run = Symbol();
	fastRun = run;
	let sampledAt = performance.now(), sampledSteps = world.n;
	let paintedAt = sampledAt;
	measuredRate = 0;
	while (fastRun === run) {
		if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
		else await new Promise(resolve => setTimeout(resolve, 0));
		if (fastRun !== run) return;
		const deadline = performance.now() + 6;
		do {
			execute(256);
		} while (playing && performance.now() < deadline);
		const now = performance.now();
		if (now - sampledAt >= 250) {
			measuredRate = Math.round((world.n - sampledSteps) * 1000 / (now - sampledAt));
			sampledAt = now;
			sampledSteps = world.n;
		}
		if (!playing || now - paintedAt >= 100) {
			render();
			paintedAt = performance.now();
		}
		if (!playing) revealActiveRule();
	}
}
function stop() {
	playing = false;
	cancelAnimationFrame(frame);
	fastRun = undefined;
}
function start() {
	if (world.n >= maxSteps || !nextRule()?.actions.length) return;
	playing = true;
	lastTime = performance.now();
	carry = 0;
	if (useMax()) runMax();
	else frame = requestAnimationFrame(loop);
	render();
}
function loop(t) {
	if (!playing) return;
	const dt = Math.min(0.12, (t - lastTime) / 1000);
	lastTime = t;
	carry += dt * getRate();
	// The 120 ms time cap bounds each frame to 2,400 steps at 20,000/s.
	const n = Math.floor(carry);
	if (n > 0) {
		carry -= n;
		execute(n);
		render();
		if (!playing) revealActiveRule();
	}
	if (playing && useMax()) runMax();
	else if (playing) frame = requestAnimationFrame(loop);
}
let mapWarning = '';
let patterned = false;
function reset() {
	stop();
	manual = false;
	drag = null;
	world = fresh();
	activeBranch = null;
	const tileColors = new Set(tile.flat());
	patterned = tileColors.size > 1;
	const missing = [...tileColors].filter((c) => !rules.byColor.has(c)).map((c) => names[c]);
	mapWarning = missing.length ? 'The ant will stop on cells without a rule: ' + missing.join(', ') + '.' : '';
	render();
}
const cv = $('world'),
	ctx = cv.getContext('2d');
// Keep the camera in grid coordinates, independent of simulation state.
let manual = false;
let camera = { x: 0.5, y: 0.5, scale: 1 };
let drag = null;
const maxScale = 160;
let minScale = 1;

function zoom(factor, dx = 0, dy = 0) {
	const old = camera.scale;
	const scale = Math.min(maxScale, Math.max(minScale, old * factor));
	// Keep the grid point under the pointer fixed.
	camera.x += dx * (1 / old - 1 / scale);
	camera.y += dy * (1 / old - 1 / scale);
	camera.scale = scale;
	manual = true;
	draw();
}

function pan(dx, dy) {
	manual = true;
	camera.x -= dx / camera.scale;
	camera.y -= dy / camera.scale;
	draw();
}

function fitTrail() {
	manual = false;
	drag = null;
	draw();
}

$('zoom-in').onclick = () => zoom(1.5);
$('zoom-out').onclick = () => zoom(1 / 1.5);
$('auto-zoom').onclick = () => manual ? fitTrail() : zoom(1);
cv.addEventListener('wheel', (event) => {
	if (!manual || event.ctrlKey || event.metaKey || !event.deltaY) return;
	event.preventDefault();
	const rect = cv.getBoundingClientRect();
	const delta = event.deltaY * (event.deltaMode === 0 ? 1 : 32);
	zoom(Math.exp(-Math.max(-0.5, Math.min(0.5, delta / 280))),
		event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
}, { passive: false });
cv.onpointerdown = (event) => {
	if (!event.isPrimary || event.button !== 0 || (event.pointerType === 'touch' && !manual)) return;
	cv.setPointerCapture(event.pointerId);
	drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
};
cv.onpointermove = (event) => {
	if (drag?.id !== event.pointerId) return;
	const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
	if (!dx && !dy) return;
	drag.x = event.clientX;
	drag.y = event.clientY;
	pan(dx, dy);
};
cv.onlostpointercapture = (event) => {
	if (drag?.id === event.pointerId) drag = null;
};
cv.onkeydown = (event) => {
	if (event.ctrlKey || event.metaKey || event.altKey) return;
	switch (event.key) {
		case '+': case '=': zoom(1.5); break;
		case '-': zoom(1 / 1.5); break;
		case 'ArrowLeft': pan(48, 0); break;
		case 'ArrowRight': pan(-48, 0); break;
		case 'ArrowUp': pan(0, 48); break;
		case 'ArrowDown': pan(0, -48); break;
		case '0': fitTrail(); break;
		default: return;
	}
	event.preventDefault();
};
function draw() {
	const rect = cv.getBoundingClientRect();
	const W = rect.width,
		H = rect.height;
	if (W < 1 || H < 1) return;
	const dpr = Math.min(2, window.devicePixelRatio || 1);
	if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
		cv.width = Math.round(W * dpr);
		cv.height = Math.round(H * dpr);
	}
	ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
	const x0 = world.minX,
		x1 = world.maxX,
		y0 = world.minY,
		y1 = world.maxY;
	const requiredW = Math.max(9, x1 - x0 + 7),
		requiredH = Math.max(9, y1 - y0 + 7);
	// Visited bounds only grow. Recompute the scale so a larger viewport can use the extra space.
	const fit = Math.min(W / requiredW, H / requiredH, 52);
	minScale = Math.min(1, fit / 2);
	if (!manual) camera = { x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, scale: fit };
	const { scale: s, x: cx, y: cy } = camera;
	const ox = W / 2 - cx * s,
		oy = H / 2 - cy * s;
	drawMap(ctx, world, inks, background, W, H, ox, oy, s, true);
	ctx.strokeStyle = '#4384b0';
	ctx.lineWidth = 1.4;
	const originSize = Math.max(4, s * 0.76);
	ctx.strokeRect(ox + s / 2 - originSize / 2, oy + s / 2 - originSize / 2, originSize, originSize);
	ctx.save();
	ctx.translate(ox + (world.x + 0.5) * s, oy + (world.y + 0.5) * s);
	ctx.rotate((world.d * Math.PI) / 2);
	const a = Math.max(4.5, s * 0.43);
	ctx.beginPath();
	ctx.moveTo(0, -a * 1.13);
	ctx.lineTo(a * 0.9, a * 0.8);
	ctx.lineTo(0, a * 0.42);
	ctx.lineTo(-a * 0.9, a * 0.8);
	ctx.closePath();
	ctx.fillStyle = '#c65c35';
	ctx.fill();
	ctx.strokeStyle = '#fffefa';
	ctx.lineWidth = Math.max(1, s * 0.045);
	ctx.stroke();
	ctx.restore();
	cv.classList.toggle('manual', manual);
	$('auto-zoom').setAttribute('aria-pressed', !manual);
	$('auto-zoom').title = manual ? 'Fit the whole trail automatically' : 'Switch to manual zoom';
	$('zoom-in').disabled = s >= maxScale;
	$('zoom-out').disabled = s <= minScale;
	$('viewInfo').textContent = Math.ceil(W / s) + ' × ' + Math.ceil(H / s);
}
function updateSaveMap() {
	const save = $('save-png');
	const disabled = save.hasAttribute('aria-busy') || (!patterned && world.cells.size === 0);
	if (save.disabled !== disabled) save.disabled = disabled;
}
function render() {
	updateSaveMap();
	draw();
	$('count').textContent = fmt(world.n);
	$('changedCount').textContent = fmt(world.cells.size);
	$('rate').textContent = !playing ? '—' : fastRun
		? (measuredRate ? compactRate.format(measuredRate) : '…')
		: fmt(Math.round(getRate()));
	let message = '';
	const reached = world.n >= maxSteps;
	const current = color(world);
	const rule = nextRule();
	const blocked = !rule?.actions.length;
	const warning = blocked
		? names[current] + (rule ? ' rule is empty. Add an action.' : ' has no rule. Add one to continue.')
		: mapWarning;
	const notice = $('missing');
	if (notice.textContent !== warning) {
		notice.hidden = !warning;
		notice.textContent = warning;
	}
	if (reached && !blocked) {
		message =
			`Completed ${fmt(world.n)} ${world.n === 1 ? 'step' : 'steps'}. ` +
			(world.n >= ceiling
				? 'Maximum reached. Reset to start again.'
				: 'Raise the limit to continue or reset to start again.');
	}
	if ($('status').textContent !== message) $('status').textContent = message;
	$('play').textContent = playing ? 'Pause' : world.n ? 'Continue' : 'Run';
	$('play').disabled = $('step').disabled = $('stride').disabled = reached || blocked;
	document
		.querySelectorAll('[data-branch]')
		.forEach((e) => e.classList.toggle('active', Number(e.dataset.branch) === activeBranch));
}
function change() {
	if (picker.matches(':popover-open')) picker.hidePopover();
	reset();
	buildProgram();
}
function moveItem(list, from, to) {
	list.splice(to, 0, list.splice(from, 1)[0]);
}

function removeButton(label, onRemove) {
	const button = document.createElement('button');
	button.className = 'remove';
	button.textContent = '×';
	button.title = label;
	button.setAttribute('aria-label', label);
	button.onclick = () => {
		onRemove();
		change();
	};
	return button;
}

const directionPaths = {
	R: 'M5 20v-7a6 6 0 0 1 6-6h9m-5-5 5 5-5 5',
	L: 'M19 20v-7a6 6 0 0 0-6-6H4m5-5L4 7l5 5',
	U: 'M19 21V10a7 7 0 0 0-14 0v8m-4-5 4 5 5-5',
	M: 'M5 12l7-7 7 7M5 20l7-7 7 7',
	B: 'M5 4l7 7 7-7M5 12l7 7 7-7',
};

const picker = $('action-picker');

function editAction(anchor, branch, index) {
	const list = rules.rows[branch].actions;
	const current = list[index];
	const moving = current && isMove(current);
	const selected = moving ? current[0] : current;
	const options = $('action-options');
	options.replaceChildren();
	let cells = moving ? distance(current) : 1;
	const minus = $('distance-minus');
	const plus = $('distance-plus');
	function updateDistance() {
		$('distance').value = String(cells);
		minus.disabled = cells === 1;
		plus.disabled = cells === 10;
	}
	function adjustDistance(delta) {
		cells = Math.max(1, Math.min(10, cells + delta));
		const action = selected + (cells === 1 ? '' : cells);
		list[index] = action;
		updateDistance();
		// Keep the picker and its anchor in place for successive clicks.
		updateActionButton(anchor, branch, index);
		reset();
		syncProgramPreset();
	}
	minus.onclick = () => adjustDistance(-1);
	plus.onclick = () => adjustDistance(1);
	updateDistance();
	$('distance-row').hidden = !moving;
	$('delete-action').hidden = !current;

	function commit(value) {
		const action = value && value + (isMove(value) && cells > 1 ? cells : '');
		picker.hidePopover();
		if (action === list[index]) {
			anchor.focus({ preventScroll: true });
			return;
		}
		if (action) list[index] = action;
		else list.splice(index, 1);
		change();
		const actions = document.querySelector('[data-list="' + branch + '"]');
		const next = actions.querySelectorAll('.action-button')[index] ||
			actions.closest('.branch').querySelector('.add');
		next.focus({ preventScroll: true });
		if (action && isMove(action) && !moving) {
			editAction(next, branch, index);
			$('distance-plus').focus({ preventScroll: true });
		}
	}

	for (const [value, label] of Object.entries(ACTIONS)) {
		const option = document.createElement('button');
		option.setAttribute('aria-pressed', value === selected);
		appendActionIcon(option, value);
		option.append(label);
		option.onclick = () => commit(value);
		options.append(option);
	}
	$('delete-action').onclick = () => commit(null);

	showPicker(picker, anchor);
	(options.querySelector('[aria-pressed="true"]') || options.firstElementChild).focus({ preventScroll: true });
}

function showPicker(picker, anchor) {
	function position() {
		const rect = anchor.getBoundingClientRect();
		if (!anchor.isConnected || rect.bottom <= 0 || rect.top >= innerHeight) {
			picker.hidePopover();
			return;
		}
		const top = rect.bottom + picker.offsetHeight + 14 <= innerHeight
			? rect.bottom + 6 : rect.top - picker.offsetHeight - 6;
		picker.style.top = Math.max(8, top) + 'px';
		picker.style.left = Math.max(8, Math.min(innerWidth - picker.offsetWidth - 8, rect.left)) + 'px';
	}
	picker.showPopover();
	const controller = new AbortController();
	const { signal } = controller;
	window.addEventListener('scroll', position, { capture: true, signal });
	window.addEventListener('resize', position, { signal });
	picker.addEventListener('beforetoggle', () => controller.abort(), { once: true });
	position();
}

// All single-choice controls use the same trigger, selection and keyboard behavior.
const menu = $('choice-menu');
function choice(button, label, items, initial, onChange, { withColor = false, disabled, order = Object.keys(items) } = {}) {
	function display(target, value) {
		target.replaceChildren();
		if (withColor) appendActionIcon(target, value);
		target.append(items[value]);
	}
	function setValue(value) {
		button.value = value;
		display(button, value);
		button.setAttribute('aria-label', label + ': ' + items[value]);
	}
	button.className = 'choice';
	button.setAttribute('aria-haspopup', 'menu');
	button.setAttribute('aria-expanded', 'false');
	button.popoverTargetElement = menu;
	setValue(initial);
	button.onclick = (event) => {
		event.preventDefault();
		if (menu.matches(':popover-open')) {
			const same = button.getAttribute('aria-expanded') === 'true';
			menu.hidePopover();
			if (same) return;
		}
		labWindow.append(menu);
		menu.setAttribute('aria-label', label);
		menu.style.minWidth = button.offsetWidth + 'px';
		menu.replaceChildren();
		for (const value of order) {
			const option = document.createElement('button');
			display(option, value);
			option.disabled = disabled?.(value) ?? false;
			option.setAttribute('role', 'menuitemradio');
			option.setAttribute('aria-checked', value === button.value);
			option.tabIndex = -1;
			option.onclick = () => {
				menu.hidePopover();
				button.focus({ preventScroll: true });
				if (value === button.value) return;
				setValue(value);
				onChange(value);
			};
			menu.append(option);
		}
		menu.onbeforetoggle = (e) => button.setAttribute('aria-expanded', e.newState === 'open');
		showPicker(menu, button);
		menu.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
		menu.onkeydown = (e) => {
			if (e.key === 'Tab' || e.key === 'Escape') {
				menu.hidePopover();
				button.focus({ preventScroll: true });
				if (e.key === 'Escape') e.preventDefault();
				return;
			}
			const options = [...menu.querySelectorAll('button:enabled')];
			const index = options.indexOf(document.activeElement);
			const n = options.length;
			const next = { ArrowDown: (index + 1) % n, ArrowUp: (index + n - 1) % n, Home: 0, End: n - 1 }[e.key];
			if (next === undefined) return;
			e.preventDefault();
			options[next].focus();
		};
	};
	button.onkeydown = (e) => {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			button.click();
		}
	};
	return setValue;
}
function colorChoice(button, color, label, onChange) {
	return choice(button, label, names, color, onChange, { withColor: true });
}

const cellOptions = (count) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
	[i + 1, i === 0 ? '1 cell' : (i + 1) + ' cells']));
const setProgram = choice($('preset'), 'Program', {
	classic: 'B&W Cycle', six: '6-Color Cycle', custom: 'Custom'
}, 'classic', loadProgram, { disabled: (value) => value === 'custom' && !customRules });
const speedLabels = Object.fromEntries(speeds.map(value =>
	[value, value === 'auto' ? 'Auto' : value === 'max' ? 'Max' : fmt(Number(value)) + ' /s']));
const setSpeed = choice($('speed'), 'Speed', speedLabels, 'auto', () => {
	if (playing) {
		stop();
		start();
	} else render();
}, { order: speeds });

function appendActionIcon(button, value) {
	if (value in directionPaths) {
		const ns = 'http://www.w3.org/2000/svg';
		const icon = document.createElementNS(ns, 'svg');
		icon.setAttribute('viewBox', '0 0 24 24');
		icon.setAttribute('aria-hidden', 'true');
		const path = document.createElementNS(ns, 'path');
		path.setAttribute('d', directionPaths[value]);
		icon.append(path);
		button.append(icon);
	} else {
		const dot = document.createElement('span');
		dot.style.backgroundColor = inks[value];
		button.append(dot);
	}
}

function updateActionButton(button, branch, index) {
	const { color, actions } = rules.rows[branch];
	const action = actions[index];
	const label = names[color] + ', action ' + (index + 1);
	button.replaceChildren();
	appendActionIcon(button, isMove(action) ? action[0] : action);
	if (isMove(action)) button.append(distance(action));
	button.title = describeAction(action);
	button.setAttribute('aria-label', label + ', ' + button.title);
	return label;
}

function buildActions(branch, box, header) {
	const list = rules.rows[branch].actions;
	box.className = 'actions';
	box.dataset.list = branch;
	list.forEach((a, i) => {
		const row = document.createElement('div');
		row.className = 'block' + (colors.includes(a) ? ' paint' : '');
		const button = document.createElement('button');
		button.className = 'action-button';
		const label = updateActionButton(button, branch, i);
		button.setAttribute('aria-haspopup', 'dialog');
		button.onclick = () => editAction(button, branch, i);
		dragHandle(
			row,
			label,
			'.block',
			(target, index) => {
				const next = rules.rows[target.dataset.list].actions;
				if (next !== list && next.length >= actionLimit) return;
				next.splice(index, 0, list.splice(i, 1)[0]);
				change();
			},
			button,
		);
		row.append(button);
		box.append(row);
	});
	const add = document.createElement('button');
	add.className = 'add';
	add.textContent = '+ Action';
	add.setAttribute('aria-label', 'Add action to ' + rules.rows[branch].color);
	add.disabled = list.length >= actionLimit;
	add.onclick = () => editAction(add, branch, list.length);
	header.insertBefore(add, header.lastElementChild);
}

function syncProgramPreset() {
	const entries = rules.rows;
	const current = entries.length <= 6 ? JSON.stringify(entries) : null;
	const isClassic = current === JSON.stringify(classic());
	const isSix = current === JSON.stringify(sixColors());
	// Preserve the previous custom version if the next edit (including a deletion)
	// returns to a preset. Large programs never need a full copy.
	if (!isClassic && !isSix) {
		customRules = entries.length <= colors.length + 1 ? new RuleBook(structuredClone(entries)) : rules;
	}
	setProgram(isClassic ? 'classic' : isSix ? 'six' : 'custom');
}

function buildProgram() {
	const root = $('conditions');
	root.replaceChildren();
	const entries = rules.rows;
	const pages = Math.ceil(entries.length / pageSize);
	page = Math.min(page, pages - 1);
	$('pager').hidden = pages === 1;
	$('page').value = page + 1;
	$('page').max = pages;
	$('pages').textContent = '/ ' + fmt(pages);
	$('prev-page').disabled = page === 0;
	$('next-page').disabled = page === pages - 1;

	syncProgramPreset();
	const start = page * pageSize;
	for (let branch = start; branch < Math.min(start + pageSize, entries.length); branch++) {
		const { color } = entries[branch];
		const box = document.createElement('div');
		box.className = 'branch';
		box.dataset.branch = branch;
		box.classList.toggle('active', branch === activeBranch);
		const h = document.createElement('div');
		h.className = 'branchhead';
		const handle = dragHandle(box, color + ' rule', '.branch', (_, index) => {
			moveItem(entries, branch, start + index);
			rules = new RuleBook(entries);
			change();
		});
		const choice = document.createElement('button');
		colorChoice(choice, color, 'Cell color', (next) => {
			entries[branch].color = next;
			rules = new RuleBook(entries);
			change();
			root.querySelector('[data-branch="' + branch + '"] .choice').focus({ preventScroll: true });
		});
		h.append(
			handle,
			'If cell is',
			choice,
			removeButton('Delete ' + color + ' rule', () => {
				entries.splice(branch, 1);
				rules = new RuleBook(entries);
			}),
		);
		h.querySelector('.remove').disabled = entries.length === 1;
		const actions = document.createElement('div');
		buildActions(branch, actions, h);
		box.append(h, actions);
		root.append(box);
	}
}
function revealActiveRule() {
	if (activeBranch === null) return;
	const activePage = Math.floor(activeBranch / pageSize);
	if (page !== activePage) showPage(activePage);
	const program = $('program');
	const row = $('conditions').children[activeBranch % pageSize].getBoundingClientRect();
	const top = program.querySelector('.loophead').getBoundingClientRect().bottom;
	const bottom = program.getBoundingClientRect().bottom - 4;
	if (row.top < top) program.scrollTop += Math.floor(row.top - top);
	else if (row.bottom > bottom) program.scrollTop += Math.ceil(row.bottom - bottom);
}
function showPage(index) {
	page = Math.max(0, index);
	buildProgram();
	$('program').scrollTop = 0;
}
$('prev-page').onclick = () => showPage(page - 1);
$('next-page').onclick = () => showPage(page + 1);
$('page').onchange = () => showPage(Math.trunc(Number($('page').value)) - 1);
$('more').onclick = () => {
	const c = [...tile.flat(), ...colors].find(c => !rules.byColor.has(c)) ||
		colors[rules.rows.length % colors.length];
	rules.append({ color: c, actions: ['R', c === 'white' ? 'black' : 'white', 'M'] });
	page = Math.floor((rules.rows.length - 1) / pageSize);
	change();
	$('program').scrollTop = $('program').scrollHeight;
};
function loadProgram(value) {
	$('program').scrollTop = 0;
	page = 0;
	rules = value === 'custom' ? customRules : new RuleBook(value === 'classic' ? classic() : sixColors());
	change();
}
$('play').onclick = () => {
	if (playing) {
		stop();
		render();
		revealActiveRule();
	} else start();
};
const stride = $('stride');
stride.onclick = () => {
	const fast = stride.value === '1';
	stride.value = fast ? '1000' : '1';
	$('step').textContent = fast ? '+1000' : 'Step';
	stride.title = fast ? 'Switch to 1 step' : 'Switch to 1000 steps';
	stride.setAttribute('aria-label', stride.title);
};
$('step').onclick = () => {
	stop();
	execute(Number(stride.value));
	render();
	revealActiveRule();
};
$('reset').onclick = reset;
const limitUnits = { B: 1_000_000_000, M: 1_000_000, K: 1_000 };
function formatLimit(value) {
	if (value === ceiling) return 'Max';
	// Only shorten values that can be displayed without rounding.
	for (const [suffix, unit] of Object.entries(limitUnits)) {
		if (value >= 10 * unit && value % unit === 0) return value / unit + suffix;
	}
	return String(value);
}
function limitInput() {
	return limit.value.normalize('NFKC').trim().toUpperCase();
}
function readLimit() {
	const input = limitInput();
	if (input === 'MAX') return ceiling;
	const match = input.match(/^(\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)\s*([KMB]?)$/);
	if (!match) return maxSteps;
	const [whole, fraction = ''] = match[1].replaceAll(',', '').split('.');
	const unit = limitUnits[match[2]] ?? 1;
	const places = String(unit).length - 1;
	const partial = fraction.padEnd(places, '0').slice(0, places);
	const rounded = fraction[places] >= '5' ? 1 : 0;
	return clampLimit(Number(whole || '0') * unit + Number(partial || '0') + rounded);
}
function clampLimit(value) {
	return Math.min(ceiling, Math.max(1, value));
}
function setLimit(value) {
	maxSteps = clampLimit(value);
	limit.value = formatLimit(maxSteps);
	limit.title = maxSteps === ceiling ? 'Max' : fmt(maxSteps) + (maxSteps === 1 ? ' step' : ' steps') + ' (e.g. 20K, 10M, 10B)';
	limit.setAttribute('aria-valuenow', maxSteps);
	if (world.n >= maxSteps) {
		stop();
		revealActiveRule();
	}
	render();
}
function adjustLimit(direction) {
	const value = readLimit();
	const increment = 10 ** Math.max(0, String(value).length - 2);
	setLimit(value + direction * increment);
}
limit.onfocus = () => limit.select();
function applyMax(event) {
	if (!event.isComposing && limitInput() === 'MAX') setLimit(ceiling);
}
limit.oninput = applyMax;
limit.oncompositionend = applyMax;
limit.onblur = () => setLimit(readLimit());
limit.onkeydown = (event) => {
	if (event.isComposing) return;
	if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
		event.preventDefault();
		adjustLimit(event.key === 'ArrowUp' ? 1 : -1);
	} else if (event.key === 'Enter') limit.blur();
	else if (event.key === 'Escape') limit.value = formatLimit(maxSteps);
};
$('limit-up').onclick = () => adjustLimit(1);
$('limit-down').onclick = () => adjustLimit(-1);
const labWindow = $('lab-window');
const fullscreen = $('fullscreen');
let previousScroll = 0;

function syncFullscreen() {
	const expanded = document.fullscreenElement === labWindow || labWindow.classList.contains('fill-window');
	labWindow.classList.toggle('expanded', expanded);
	fullscreen.title = expanded ? 'Exit fullscreen' : 'Enter fullscreen';
	fullscreen.setAttribute('aria-label', fullscreen.title);
	if (!expanded) {
		if (previousScroll === null) {
			$('experiment').scrollIntoView({ behavior: 'instant' });
		} else {
			window.scrollTo(0, previousScroll);
		}
		fullscreen.focus({ preventScroll: true });
	}
	draw();
}

function exitWindow() {
	labWindow.classList.remove('fill-window');
	syncFullscreen();
	const url = new URL(location.href);
	if (url.searchParams.get('view') === 'lab') {
		url.searchParams.delete('view');
		history.replaceState(history.state, '', url);
	}
}

fullscreen.onclick = async () => {
	if (document.fullscreenElement === labWindow) return document.exitFullscreen();
	if (labWindow.classList.contains('fill-window')) return exitWindow();
	previousScroll = window.scrollY;
	if (document.fullscreenEnabled && labWindow.requestFullscreen) {
		try {
			await labWindow.requestFullscreen();
			return;
		} catch {
			// Embedded browsers may disallow native fullscreen.
		}
	}
	fillWindow();
};
function fillWindow() {
	labWindow.classList.add('fill-window');
	syncFullscreen();
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && !event.defaultPrevented && labWindow.classList.contains('fill-window')
		&& !labWindow.querySelector(':popover-open')) exitWindow();
});
document.addEventListener('visibilitychange', () => {
	if (document.hidden && playing) {
		stop();
		render();
	}
});
window.addEventListener('resize', render);
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => draw()).observe($('viewport'));
function initialize() {
	const initial = setupSharing({
		snapshot: () => ({
			map, rows: rules.rows, speed: $('speed').value, limit: maxSteps,
		}),
		steps: () => world.n,
		updateSaveMap,
		exportPNG: () => patternPNG(world, tile, inks),
	});
	const map = initial?.map ?? blankMap();
	if (initial) {
		rules = new RuleBook(initial.rows);
		setSpeed(initial.speed);
	}
	buildProgram();
	mapEditor({
		map, choice, widthOptions: cellOptions(4), colorChoice, names, inks,
		onChange(next) {
			tile = next;
			background = tileFill(ctx, tile, inks);
			reset();
		},
	});
	if (initial) {
		setLimit(initial.limit);
		const code = new URLSearchParams(location.search).get('c');
		const example = [...document.querySelectorAll('.challenge a')].find(link =>
			new URL(link.href).searchParams.get('c') === code);
		document.querySelector('[data-copy="guess"]').hidden = true;
		if (example) {
			const prompt = $('challenge-prompt');
			prompt.textContent = example.closest('.challenge').querySelector('p').textContent;
			prompt.hidden = false;
		} else {
			document.querySelector('[data-copy="sharedIntro"]').hidden = false;
		}
	}
}
initialize();
// Direct links can fill the browser viewport without a fullscreen gesture.
if (new URLSearchParams(location.search).get('view') === 'lab') {
	previousScroll = null;
	fillWindow();
}
