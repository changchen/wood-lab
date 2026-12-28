import { readShare, shareURL } from './config.js';

const $ = id => document.getElementById(id);

export function setupSharing({ snapshot, steps, exportPNG, updateSaveMap }) {
	const fallback = $('link-fallback');
	fallback.onblur = () => { fallback.hidden = true; };
	const feedback = $('share-status');
	const code = new URLSearchParams(location.search).get('c');
	let initial;
	let timeout;

	function report(message, success = false) {
		clearTimeout(timeout);
		feedback.classList.toggle('visually-hidden', success);
		feedback.textContent = message;
		timeout = setTimeout(() => { feedback.textContent = ''; }, 4000);
	}

	function successIndicator(button) {
		const path = button.querySelector('svg path');
		const icon = path.getAttribute('d');
		let reset;
		return message => {
			clearTimeout(reset);
			path.setAttribute('d', 'M4 12l5 5L20 6');
			reset = setTimeout(() => path.setAttribute('d', icon), 1600);
			report(message, true);
		};
	}

	if (code !== null) {
		try {
			initial = readShare(code);
		} catch {
			report('Invalid link. Using defaults.');
		}
	}

	const copy = $('copy-link');
	const copied = successIndicator(copy);
	copy.onclick = async () => {
		const n = steps();
		const url = shareURL(location, snapshot(), n);
		if (!url) {
			report('Too many rules for a link. Try Save Map.');
			return;
		}
		try {
			await navigator.clipboard.writeText(url);
			fallback.hidden = true;
			copied('Link copied');
		} catch {
			fallback.value = url;
			fallback.hidden = false;
			fallback.focus();
			fallback.select();
			report('Copy the selected link below.');
		}
	};

	const download = $('save-png');
	const exported = successIndicator(download);
	download.onclick = async () => {
		const n = steps();
		download.setAttribute('aria-busy', 'true');
		updateSaveMap();
		try {
			const blob = await exportPNG();
			const link = document.createElement('a');
			link.download = `langtons-ant-${n}-${n === 1 ? 'step' : 'steps'}.png`;
			link.href = URL.createObjectURL(blob);
			setTimeout(() => URL.revokeObjectURL(link.href), 60000);
			link.hidden = true;
			document.body.append(link);
			try {
				link.click();
			} finally {
				link.remove();
			}
			exported('PNG ready');
		} catch {
			report('Could not export PNG.');
		} finally {
			download.removeAttribute('aria-busy');
			updateSaveMap();
		}
	};

	return initial;
}
