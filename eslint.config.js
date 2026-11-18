import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';

// Renderer-independent modules: no Three.js, DOM, or browser storage.
const PURE_MODULES = [
  'src/i18n.js',
  'src/types.js',
  'src/fx/crt-settings.js',
  'src/audio/mix.js',
  'src/audio/cues.js',
  'src/audio/dispatch.js',
  'src/audio/footsteps.js',
  'src/audio/clock.js',
  'src/audio/ambience.js',
  'src/player/gait.js',
  'src/app/fixed-step.js',
  'src/app/quality.js',
  'src/app/flow.js',
  'src/app/controller.js',
  'src/app/effects.js',
  'src/app/gesture.js',
  'src/app/pause.js',
  'src/app/settings.js',
  'src/input/binding-labels.js',
  'src/input/keyboard-state.js',
  'src/input/gamepad-state.js',
  'src/input/menu-actions.js',
  'src/input/capture.js',
  'src/ui/screens/navigation.js',
  'src/ui/screens/registry.js',
  'src/ui/castle-map.js',
  'src/ui/clock-dial.js',
  'src/app/save-effects.js',
  'src/app/stage-loader.js',
  'src/app/stage-lifecycle.js',
  'src/save/schema.js',
  'src/save/save-store.js',
  'src/config.js',
  'src/config/**/*.js',
  'src/game/**/*.js',
  'src/mechanisms/**/*.js',
  'src/level/registry.js',
  'src/level/world.js',
  'src/app/scene-manager.js',
  'src/level/select.js',
  'src/time/**/*.js',
  'src/shadow/geometry.js',
  'src/shadow/night-layers.js',
  'src/shadow/style.js',
  'src/shadow/query.js',
  'src/player/movement.js',
  'src/player/collision.js',
  'src/dev/**/*.js',
];

const PURE_MESSAGE = 'Pure modules must stay independent of Three.js and the browser.';

export default defineConfig([
  { ignores: ['dist/', 'node_modules/', 'coverage/', 'artifacts/', '.claude/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'all' }],
    },
  },
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['tests/**/*.js', 'bench/**/*.js', '*.config.js'], languageOptions: { globals: globals.node } },
  {
    files: PURE_MODULES,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'three', message: PURE_MESSAGE }],
          patterns: [{ group: ['three/*'], message: PURE_MESSAGE }],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'localStorage', 'sessionStorage', 'navigator'].map((name) => ({
          name,
          message: PURE_MESSAGE,
        })),
      ],
    },
  },
]);
