# Primary agent plan/build modes

This Pi extension provides two modes for the current primary agent. It does not create or invoke subagents.

## Modes

- **Plan**: only `read`, `grep`, `find`, and `ls` are active. `bash`, `edit`, `write`, and all custom tools are unavailable and blocked.
- **Build**: restores the exact tool set that was active before entering plan mode.

Mode state is stored in the Pi session and restored when that session is resumed.

## Controls

- `/plan` — switch to read-only plan mode
- `/build` — switch to build mode
- `/mode` — select a mode
- `/mode plan` or `/mode build` — select directly
- `Ctrl+Shift+M` — toggle modes
- `pi --plan` — start a new session in plan mode

Run `/reload` after changing the extension.

## Security boundary

This is an agent tool-permission boundary, not an operating-system sandbox. Trusted extensions still execute with the user's permissions, and commands manually entered with `!` or `!!` are user actions rather than agent tool calls.
