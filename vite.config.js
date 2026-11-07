import path from 'node:path';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';

const LEVEL_FILE = /^levels\/[^/]+\.json$/;

/**
 * Dev server only: sends saved level JSON files to the page as a custom HMR event instead of a
 * full reload. The campaign order and created or deleted files keep Vite's default full reload.
 * @returns {import('vite').Plugin}
 */
function levelHotReload() {
  return {
    name: 'half-past-shade:level-hot-reload',
    apply: 'serve',
    async hotUpdate({ type, file, modules, read, server }) {
      if (process.env.VITEST || this.environment.name !== 'client') return;
      const rel = path.relative(server.config.root, file).split(path.sep).join('/');
      if (!LEVEL_FILE.test(rel) || type !== 'update' || path.basename(rel) === 'campaign.json') return;
      const text = await read();
      // A later full reload must serve the edited file, not the cached transform.
      for (const mod of modules) this.environment.moduleGraph.invalidateModule(mod);
      this.environment.hot.send({ type: 'custom', event: 'hps:level-json', data: { file: rel, text } });
      return [];
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [levelHotReload()],
  server: { watch: { ignored: ['**/artifacts/**'] } },
  test: {
    // Local artifacts and other checkouts are not part of this project's suite.
    exclude: [...configDefaults.exclude, '.claude/**', 'artifacts/**'],
    // Bound contention between CPU-heavy route searches without weakening their time budgets.
    maxWorkers: 2,
  },
});
