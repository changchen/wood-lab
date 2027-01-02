import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const articleMetadata = new URL('../src/content/exploring-langtons-ant/metadata.json', import.meta.url);
const copyFiles = [
	articleMetadata,
	new URL('../src/content/exploring-langtons-ant/content.json', import.meta.url),
	new URL('../src/content/langtons-ant/copy.json', import.meta.url),
];
const themesFile = new URL('../src/themes.json', import.meta.url);
const picker = new URL('./themes.html', import.meta.url);

// Both local editors use the same loopback and origin checks.
export default {
	name: 'wood-lab-local-editor',
	apply: 'serve',
	configureServer(server) {
		// Astro strips the configured base path before invoking Vite middleware.
		server.middlewares.use('/__themes', (req, res) => {
			const html = readFileSync(picker, 'utf8').replace('/*themes*/', () => readFileSync(themesFile, 'utf8'));
			res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(html);
		});
		server.middlewares.use(async (req, res, next) => {
			const path = req.url?.split('?')[0].replace(/\/$/, '');
			if (path !== '/__save-ant' && path !== '/__save-theme') return next();
			const { host, origin, 'content-type': type } = req.headers;
			if (req.method !== 'POST' || type !== 'application/json' ||
				req.socket.remoteAddress !== '127.0.0.1' || !/^127\.0\.0\.1:\d+$/.test(host) ||
				origin !== 'http://' + host) {
				res.writeHead(403).end();
				return;
			}
			try {
				const chunks = [];
				let bytes = 0;
				for await (const chunk of req) {
					bytes += chunk.length;
					if (bytes > 128 * 1024) return res.writeHead(413).end();
					chunks.push(chunk);
				}
				const changes = JSON.parse(Buffer.concat(chunks).toString('utf8'));
				if (path === '/__save-theme') {
					const themes = JSON.parse(readFileSync(themesFile, 'utf8'));
					const { before, value } = changes ?? {};
					const validTheme = (key, names) => typeof key === 'string' && Object.hasOwn(names, key);
					if (!validTheme(value?.article, themes.names) ||
						(value.app !== 'inherit' && !validTheme(value.app, themes.names) && !validTheme(value.app, themes.appContrast))) {
						return res.writeHead(400).end();
					}
					if (before?.article !== themes.defaultTheme || before.app !== themes.defaultAppTheme) {
						return res.writeHead(409).end();
					}
					themes.defaultTheme = value.article;
					themes.defaultAppTheme = value.app;
					const tmp = new URL('./themes.json.tmp', themesFile);
					writeFileSync(tmp, JSON.stringify(themes, null, '\t') + '\n');
					renameSync(tmp, themesFile);
					return res.writeHead(204).end();
				}
				const sources = copyFiles.map(file => ({
					file, copy: JSON.parse(readFileSync(file, 'utf8')), changed: false,
				}));
				if (!Array.isArray(changes) || !changes.length) return res.writeHead(400).end();
				for (const { key, before, value } of changes) {
					const source = sources.find(({ file, copy }) =>
						(file !== articleMetadata || key === 'title' || key === 'summary') && Object.hasOwn(copy, key)
					);
					if (typeof key !== 'string' || !source ||
						typeof value !== 'string' || !value.trim() || value.length > 5000) {
						return res.writeHead(400).end();
					}
					if (source.copy[key] !== before) return res.writeHead(409).end();
					source.copy[key] = value;
					source.changed = true;
				}
				for (const { file, copy, changed } of sources) {
					if (!changed) continue;
					const temp = new URL(file.href + '.tmp');
					writeFileSync(temp, JSON.stringify(copy, null, '\t') + '\n');
					renameSync(temp, file);
				}
				res.writeHead(204).end();
			} catch (error) {
				res.writeHead(error instanceof SyntaxError ? 400 : 500).end();
			}
		});
	},
};
