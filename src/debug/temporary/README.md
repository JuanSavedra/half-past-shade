# Temporary debug shortcuts

`light-immunity.js` implements **Shift + 1** (the top-row digit, with either Shift key) while a stage is playing under `npm run dev`. It sets the current session's existing runtime `lethalLight` override to `false`, disabling death from sun, moon, and lit lamps. A repeated press keeps death disabled. F1's rule readout shows the current state; the browser console logs the first change.

Movement, clock input, collisions, mechanisms, and completion keep their normal behavior. R and a death reset preserve immunity for the current stage; loading another stage restores its normal rules. A death already in progress still finishes before the immune respawn. Nothing is written to level files or saves. The shortcut ignores menus, hidden tabs, text inputs, IME composition, key repeat, and extra Ctrl/Alt/Meta modifiers. It is not a remappable gameplay action. The app removes the listener on disposal/HMR, and Vite removes the shortcut from production builds.

To remove this testing aid:

1. Delete `src/debug/temporary/` and its companion `tests/debug/temporary/` directory.
2. In `src/app/app.js`, remove the `attachLightImmunityShortcut` import, the `removeLightImmunityShortcut` variable, the development-only installation block in `start`, and the cleanup call in `dispose`.
3. Remove the temporary shortcut's control-table row and explanatory paragraph from `docs/gameplay.md` and its file-tree entry from `docs/architecture.md`.

The shared simulation and `src/game/rules.js` need no changes.
