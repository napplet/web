const DOCS_BASE = "https://napplet.run/docs";

export interface GuideCommandOptions {
  write?: (value: string) => void;
}

export function commandGuide(options: GuideCommandOptions = {}): number {
  (options.write ?? console.log)(renderGuide());
  return 0;
}

export function renderGuide(): string {
  return `Napplet Guide
=============

2. Create the starter
   napplet create my-napplet
   cd my-napplet
   Scaffold docs: ${DOCS_BASE}/packages/boilerplate.html

3. Configure deployment metadata
   napplet init
   CLI docs: ${DOCS_BASE}/packages/cli.html

4. Equip your agent
   npx skills add napplet/web
   Skills docs: ${DOCS_BASE}/guide/agent-skills.html

5. Build and verify
   pnpm install
   pnpm verify
   Agent build guide: ${DOCS_BASE}/guide/build-note-drafts-napplet-with-ai-agent-and-skills.html

6. Preview, then deploy
   napplet paja -- pnpm vite --host 127.0.0.1
   # Optional: capture an iframe from your running preview shell
   napplet screenshot http://localhost:5173 --output preview.png
   # Deployment captures a screenshot and publishes application metadata by default
   napplet deploy --dry-run
   napplet deploy

   Missing settings are requested in a terminal. For automation:
   napplet deploy -i --json
   Use --no-color for plain terminal output.
   Deploy docs: ${DOCS_BASE}/packages/cli.html

Experimental WASM projection
----------------------------
Build and check a trusted guest project without a browser.
   napplet wasm build ./my-guest
   napplet wasm check ./my-guest/dist
   More options: napplet wasm --help

Documentation
-------------
Getting started: ${DOCS_BASE}/guide/getting-started.html
CLI reference: ${DOCS_BASE}/packages/cli.html
All docs: ${DOCS_BASE}/`;
}
