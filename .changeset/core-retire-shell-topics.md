---
"@napplet/core": minor
---

Breaking: `TOPICS` drops the shell command topics (`STREAM_*`, `KEYBINDS_*`, `WM_FOCUSED_WINDOW_CHANGED`). NAP-INC (napplet/naps#162) carries napplet-to-napplet messages only and forbids the runtime consuming a topic itself; no NAP defines those strings. `TOPICS` now holds only the stable convention topics `NOTE_OPEN`, `PROFILE_OPEN` and `DM_OPEN`. Use a domain-specific NAP for anything the shell provides.
