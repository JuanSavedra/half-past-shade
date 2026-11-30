# Development

[Back to the README](../README.md) · [Documentation index](README.md)

## Install and run

Use **Node.js 24 LTS** (`.nvmrc`). Dependencies are pinned exactly; keep `package-lock.json` updated with intentional dependency changes.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. In PowerShell, use `npm.cmd` if the script policy blocks `npm.ps1`; do not change the system policy.

```sh
npm test
npm run test:watch
npm run bench
npm run build
npm run preview
npm run lint
npm run format
npm run typecheck
npm run check
```

## Distribution

Vite builds to `dist/` with relative paths (`base: './'`) for itch.io HTML5 distribution. ZIP **the contents of `dist/`**, with `index.html` at the ZIP root. `npm run preview` serves the build locally; publishing is not automatic. Do not commit `node_modules/`, `dist/`, ignored preview artifacts, or secrets. Commits, pushes, and history changes require explicit user authorization.

## Agent skills

Community agent skills used during development are committed in `.claude/skills/` and pinned in `skills-lock.json`. Restore them with `npx skills experimental_install`, and update them with `npx skills update -p`.

| Skill | Source | Use |
|---|---|---|
| `threejs-fundamentals`, `threejs-shaders`, `threejs-postprocessing`, `threejs-performance` | `cloudai-x/threejs-skills` | Rendering, shaders, retro post-processing, frame budget |
| `level-design`, `game-feel`, `audio-design`, `game-jam`, `itch-publish` | `gamedev-skills/awesome-gamedev-agent-skills` | Stage blockouts, feedback polish, audio mixing, jam scoping, itch.io release |
| `vite`, `vitest` | `antfu/skills` | Build and test tooling |

Skills are reference material. `AGENTS.md` and `CLAUDE.md` take precedence; for example, visual tests and AI-generated art remain out of scope.
