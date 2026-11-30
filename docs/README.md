# Half Past Shade documentation

[Back to the README](../README.md)

Technical notes for contributors. [AGENTS.md](../AGENTS.md) and [CLAUDE.md](../CLAUDE.md) hold the binding development instructions; these pages record how the game currently works.

| Page                                     | Contents                                                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [Stages](stages.md)                      | The campaign at a glance and the **Current stages** record: every stage's layout, time window, sun/moon offsets, mechanisms, bands, solution  |
| [Gameplay and mechanics](gameplay.md)    | Movement, time, light and shadows, lamps, death and reset, edge exposure, immunity, controls, the F1 overlay, the rewind lesson, the ending   |
| [Interface](ui.md)                       | Screen presentation, language, Options, pause, hints, castle map, profiles, entry screens, remapping, gamepad, CRT, high contrast, credits    |
| [Audio](audio.md)                        | Approved audio content, cue routing, and the mix (source hashes and mastering live in [src/assets/audio/README.md](../src/assets/audio/README.md)) |
| [Architecture](architecture.md)          | Scene data, the source tree, the closed list of `src/config/` domain files, the app flow, night presentation, saves, graphics context loss    |
| [Level authoring](level-authoring.md)    | Level schema, decorations, the structure kit, clock-driven mechanisms, and the hot-reload authoring loop with its development parameters      |
| [Testing](testing.md)                    | Test suite overview and the **Level tests** harness: contract checks, solutions, exploit sweeps, time budget                                 |
| [Performance](performance.md)            | Performance rules, tools, budget, and applied optimizations                                                                                   |
| [Development](development.md)            | Install and run, scripts, itch.io distribution, agent skills                                                                                  |
