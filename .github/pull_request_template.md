## Summary

<!-- What changed and why, in one or two sentences. -->

## Checklist

- [ ] `npm run check` passes locally (lint, format check, type check, tests, build). CI currently runs only when triggered manually.
- [ ] Essential mechanics changed or added have unit tests in pure logic, and bug fixes include a regression test. If no test was added, the reason is stated below.
- [ ] No visual tests (appearance, colors, layout, animation, rendering, screenshots).
- [ ] Code, comments, tests, player-facing text, and the PR title use US English (en-US).
- [ ] The PR title is a conventional commit message (`feat:`, `fix:`, `docs:`, ...).
- [ ] If `AGENTS.md` or `CLAUDE.md` changed, both files have identical contents.
- [ ] Gameplay still depends only on analytical geometry, never on the GPU shadow map.
- [ ] Normal launches still start on island one and never write campaign progress into the URL; other stages open only through `?preview=<id>`.
- [ ] Played in the browser (`npm run dev` or the CI build artifact).

## Tests

<!-- Which mechanics the tests validate, or why a test is not appropriate. -->

## Played in the browser

<!-- What was checked by playing: stage, time range, behavior observed. -->
