# wood-lab
Wood Lab: experiments in time, space, information and discovery.

## Articles and licensing

Use `src/layouts/Article.astro` for articles. Set `published` to the article date in YYYY-MM-DD format. Set `updated` for substantial revisions. The byline under the title shows the author (default Chen Chang), an AI credit and the date. Override `author` or supply `aiDisclosure` as a phrase following the author's name. Set `aiDisclosure={false}` when no AI was involved. The footer links to the licenses and GitHub feedback.

The source code uses the [MIT License](LICENSE). Original article text and illustrations use [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Third-party materials retain their own terms.

## Deployment

This site is configured for GitHub Pages at:

https://changchen.github.io/wood-lab/

Pushes to `main` run the experiment tests before building and deploying the site.

## Reproduce a Langton’s Ant run

The page and Node use the same simulation. From the repository root, pass the
value of a shared link's `c` parameter to `readShare`. This example runs the
classic ant on white paper.

```js
import { readShare } from './src/experiments/langtons-ant/config.js';
import { Simulation } from './src/experiments/langtons-ant/simulation.js';

const world = new Simulation(readShare('1.0.0049-1139.auto.20000'));
const reason = world.advance(20000);
console.log(reason, world.n, world.x, world.y, world.changed);
// limit 20000 -210 184 1872
```

`advance(n)` runs at most n additional steps. It returns `null` when the batch
ends with more work possible, or `limit`, `missing`, `empty`, or `resource`.
Use `world.colorAt(x, y)` to inspect any cell, including compact checkerboard
trails. Positive y points down. Directions 0 through 3 are up, right, down, left.

The ordinary grid pauses after a whole step reaches 32,768 occupied 32×32
blocks or 2,000,000 stored changes. These are application budgets, independent
of the requested step limit. The compact checkerboard stores no individual
changes. For batch comparisons, record the actual step count and stop reason.
The shared link replays to the current step if the ant has moved, or to the
configured limit if copied at step zero.

## Edit the Langton’s Ant page locally

Run `npm run edit` and open [the local editor](http://127.0.0.1:4324/wood-lab/experiments/langtons-ant/).
Click **编辑文字** and edit the outlined text. Choose **保存到本地** or press Cmd+S / Ctrl+S to save. **取消** discards unsaved changes.

The editor updates plain text in `src/experiments/langtons-ant/copy.json`. The home page uses the same English and Chinese titles. Refresh the local editor to see the latest saved text. Static previews reflect the content at their last build. Saving does not commit or deploy anything.

## Site theme

Run `npm run edit` and open the [local palette picker](http://127.0.0.1:4324/wood-lab/__themes/). Choose **文章** for the home page and article, or **应用** for the interactive experiment. **跟随文章** links the app to the article theme. Picking another app palette unlinks them. The app-only groups **设计参考** and **对比色** preview rule blocks and the Run button. **设计参考** links to each original palette. Its colors are adapted to the experiment controls. Switching groups only changes the list of palettes. Use **保存配色** to save both choices locally, then `npm run build` to refresh the static preview. Saving does not deploy the site.

- `src/themes.json` stores `defaultTheme` and `defaultAppTheme`. Set the latter to `inherit` to follow the article theme.
- Override the defaults with `WOOD_LAB_THEME` and `WOOD_LAB_APP_THEME` in `.env.local` or GitHub Actions repository variables. The manual deployment workflow can override either for one deployment. Selecting `default` uses the repository variable, falling back to the project default.
- Both palettes use the same tokens in `src/styles/site.css`. App-only presets are listed under `appContrast` in `src/themes.json` and styled in `src/styles/app-contrast.css`. For an embedded experiment, apply `data-theme={appTheme}` from `src/site.ts` on its container. The six simulation colors stay fixed.

## Project Structure

```text
/
├── public/
├── src/
│   ├── experiments/
│   ├── layouts/
│   ├── pages/
│   ├── styles/
│   └── site.ts
└── package.json
```

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

Static assets, like images, can be placed in the `public/` directory.

## Commands

All commands are run from the root of the project:

| Command                   | Action                                           |
| :------------------------ | :----------------------------------------------- |
| `npm install`             | Installs dependencies                            |
| `npm test`                | Checks simulation, playback, drawing and sharing |
| `npm run dev`             | Starts local dev server at `localhost:4321`      |
| `npm run edit`            | Starts the local text editor on `127.0.0.1:4324` |
| `npm run build`           | Builds your production site to `./dist/`         |
| `npm run preview`         | Previews your build locally before deploying     |
| `npm run astro ...`       | Runs CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help` | Gets help using the Astro CLI                    |
