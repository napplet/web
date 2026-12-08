# Add installation-aware `napplet update`

Route `update` without project configuration. Distinguish the standalone release build from JSR and local code. Verify the release checksum and version before replacing the current executable; on Windows, finish the replacement after the running process exits. Cover detection and failure paths, exercise the replacement in the standalone CI matrix, and document reinstall guidance.
