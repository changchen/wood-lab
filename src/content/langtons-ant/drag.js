// Pointer capture keeps touch and mouse sorting identical, even between branches.
export function dragHandle(item, label, selector, move, button) {
	const handle = button || document.createElement('button');
	const isAction = selector === '.block';
	if (!button) {
		handle.className = 'grip';
		handle.title = 'Drag ' + label;
		handle.setAttribute('aria-label', handle.title);
	}
	// A pointer release after dragging can also dispatch a click on the source.
	let dragged = false;
	handle.addEventListener(
		'click',
		(event) => {
			if (dragged && event.detail !== 0) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
			dragged = false;
		},
		true,
	);
	function siblings(parent) {
		return [...parent.querySelectorAll(':scope > ' + selector)];
	}

	handle.onkeydown = (event) => {
		const delta = {
			ArrowDown: 1,
			ArrowUp: -1,
			...(isAction ? { ArrowLeft: -1, ArrowRight: 1 } : {}),
		}[event.key];
		if (!delta) return;
		event.preventDefault();
		const parent = item.parentElement;
		const items = siblings(parent);
		const index = items.indexOf(item) + delta;
		if (!items[index]) return;
		move(parent, index);
		const updated = isAction
			? document.querySelector('[data-list="' + parent.dataset.list + '"]')
			: parent;
		siblings(updated)
			[index].querySelector(isAction ? '.action-button' : '.grip')
			.focus();
	};

	handle.onpointerdown = (event) => {
		if (!event.isPrimary || event.button !== 0) return;
		dragged = false;
		const source = item.parentElement;
		const program = item.closest('#program');
		const from = siblings(source).indexOf(item);
		const rect = item.getBoundingClientRect();
		const ghost = item.cloneNode(true);
		ghost.inert = true;
		ghost.classList.add('ghost');
		ghost.style.width = rect.width + 'px';
		// A cloned select can revert to its initial option in some browsers.
		const selects = item.querySelectorAll('select');
		ghost.querySelectorAll('select').forEach((el, i) => (el.value = selects[i].value));
		let marker, target, index, frame;
		let x = event.clientX,
			y = event.clientY;
		handle.setPointerCapture(event.pointerId);

		function position() {
			ghost.style.left = rect.left + x - event.clientX + 'px';
			ghost.style.top = rect.top + y - event.clientY + 'px';
			marker?.classList.remove('drop-before', 'drop-after');
			const hit = document.elementFromPoint(x, y);
			target = isAction
				? hit?.closest('.branch')?.querySelector('.actions')
				: hit?.closest('#conditions');
			if (
				!target ||
				(target !== source && target.closest('.branch')?.querySelector('.add:disabled'))
			) {
				target = null;
				return;
			}
			const others = siblings(target).filter((row) => row !== item);
			index = others.findIndex((row) => {
				const bounds = (isAction ? row : row.querySelector('.branchhead')).getBoundingClientRect();
				if (isAction)
					return (
						y < bounds.top - 2 || (y <= bounds.bottom + 2 && x < bounds.left + bounds.width / 2)
					);
				return y < bounds.top + bounds.height / 2;
			});
			if (index < 0) index = others.length;
			if (target === source && index === from) return;
			marker = others[index] || others.at(-1);
			if (!marker) return;
			marker.classList.add(index === others.length ? 'drop-after' : 'drop-before');
		}
		function scroll() {
			const { top, bottom } = program.getBoundingClientRect();
			const speed = y < Math.max(0, top) + 36 ? -8 : y > Math.min(innerHeight, bottom) - 36 ? 8 : 0;
			if (speed) {
				const before = program.scrollTop;
				program.scrollTop += speed;
				if (before === program.scrollTop && (y < 36 || y > innerHeight - 36))
					window.scrollBy(0, speed);
				position();
			}
			frame = requestAnimationFrame(scroll);
		}
		handle.onpointermove = (e) => {
			if (e.pointerId !== event.pointerId) return;
			x = e.clientX;
			y = e.clientY;
			if (!ghost.isConnected) {
				if (Math.hypot(x - event.clientX, y - event.clientY) < 6) return;
				dragged = true;
				program.closest('#lab-window').append(ghost);
				item.classList.add('dragging');
				frame = requestAnimationFrame(scroll);
			}
			position();
		};
		function finish(e) {
			if (e.pointerId !== event.pointerId) return;
			cancelAnimationFrame(frame);
			ghost.remove();
			item.classList.remove('dragging');
			marker?.classList.remove('drop-before', 'drop-after');
			handle.onpointermove = handle.onpointerup = handle.onlostpointercapture = null;
			if (e.type === 'pointerup' && target && (target !== source || index !== from))
				move(target, index);
		}
		handle.onpointerup = handle.onlostpointercapture = finish;
	};
	return handle;
}
