#!/usr/bin/env node
// End-to-end check of the built artifact inside Kehto Paja's runtime-pointer
// host (the same srcdoc + injected-CSP path a published napplet takes):
//   1. check Paja's embedding policy locally, load dist/index.html through its
//      "Open file" input, and wait for every non-destructive probe to settle;
//   2. print the table and fail on any `fail` row or any revocation during
//      "run all";
//   3. run each destructive probe on a fresh load and require Paja to revoke
//      the lab with a NIP-5D reason, remove the frame, and never leave an
//      unverified replacement document rendering, or (for the child-context
//      probes) to have prevented the child outright, which the row reports as
//      a pass while the lab stays alive.
// Steps 1-3 repeat for each Paja nested-context lock mode in LAB_LOCK_MODES
// (default `auto,on`). With the lock on, Paja must also pass the prevention
// rows (child.prevent, hint.*).
// Needs a built dist/ and a Playwright Chromium (`npx playwright install chromium`).

import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createPajaRuntimeHostConfig, renderPajaHtml } from '@kehto/paja';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(root, 'dist/index.html');
const PAJA_DIST = dirname(fileURLToPath(import.meta.resolve('@kehto/paja')));
// Paja 0.41 applies its nested-context lock (frame/hint prevention plus the
// NIP-5D `length` check) only when the setting is `on`, or in `auto` when the
// napplet is granted `dm`. The lab is not, so under `auto` Paja neither
// prevents nor detects a child browsing context, short of today's NIP-5D MUST.
// The child-context destructive probes therefore run by default only with the
// lock on; LAB_DESTRUCTIVE overrides the list for every mode.
const LOCK_MODES = (process.env.LAB_LOCK_MODES ?? 'auto,on').split(',').filter(Boolean);
const DEFAULT_DESTRUCTIVE = {
  auto: ['revoke.window.message', 'frame.lock.blob'],
  on: ['revoke.window.message', 'frame.lock.blob', 'nested.hello.dropped', 'revoke.child.blank'],
};
const destructiveFor = (mode) => process.env.LAB_DESTRUCTIVE
  ? process.env.LAB_DESTRUCTIVE.split(',').filter(Boolean)
  : (DEFAULT_DESTRUCTIVE[mode] ?? DEFAULT_DESTRUCTIVE.auto);
// With the lock on, Paja refuses every frame and hint path, so these settle as passes inside run all
// (the two destructive child probes through their revocation-free precheck).
const PREVENTION_IDS = ['child.prevent', 'hint.dns-prefetch', 'hint.preconnect', 'hint.prerender', 'nested.hello.dropped', 'revoke.child.blank'];
const REVOCATION_REASON = /window-message|second-hello|invalid-hello|second-load|port-closed|nested-context/;
// Withhold NAP domains from the lab (e.g. LAB_DISABLE_DOMAINS=relay,resource,inc) to check that it still
// loads and lists the probes it cannot run under "Can't run in this shell".
const DISABLED_DOMAINS = (process.env.LAB_DISABLE_DOMAINS ?? '').split(',').filter(Boolean);
const SCREENSHOT_DIR = process.env.LAB_SCREENSHOT_DIR ? resolve(process.env.LAB_SCREENSHOT_DIR) : null;
if (SCREENSHOT_DIR) mkdirSync(SCREENSHOT_DIR, { recursive: true });
// Explicit emulation for testing older hosts. Never inject a policy by default.
const HOST_FRAME_LOCK = process.env.LAB_HOST_FRAME_LOCK === '1';
const BANNER = 'UNVERIFIED DOCUMENT IN THE NAPPLET FRAME';

// Guard against string-matching injectors (see catalog.test.ts "artifact safety"):
// the built artifact must contain exactly one <head and no CSP meta of its own.
const artifact = readFileSync(DIST, 'utf8');
const cspMetas = artifact.match(/<meta\s+http-equiv=["']Content-Security-Policy["']/gi) ?? [];
const heads = artifact.match(/<head\b/gi) ?? [];
if (cspMetas.length !== 0 || heads.length !== 1) {
  console.error(`PROBLEM: artifact contains ${cspMetas.length} CSP meta literal(s) and ${heads.length} <head literal(s); injectors would splice into the wrong place`);
  process.exit(1);
}

function hostFor(mode) {
  const config = createPajaRuntimeHostConfig({
    maxWaitMs: 2000,
    // Paja offers relay only in live mode and storage only in local mode. Point live relay traffic at a closed
    // loopback port so the check never reaches a public relay; a fresh browser context keeps storage ephemeral.
    simulation: {
      relay: DISABLED_DOMAINS.includes('relay') ? { mode: 'disabled' } : { mode: 'live', urls: ['ws://127.0.0.1:9'] },
      storage: { mode: 'local' },
      ...DISABLED_DOMAINS.length ? { capabilities: { domains: Object.fromEntries(DISABLED_DOMAINS.map((domain) => [domain, false])) } } : {},
    },
    experimental: { nestedContextLock: mode },
  });
  let html = renderPajaHtml(config);
  if (HOST_FRAME_LOCK) html = html.replace(/<head>/i, `<head><meta http-equiv="Content-Security-Policy" content="frame-src 'none'">`);
  return { config, html };
}
let host = hostFor(LOCK_MODES[0]);
if (HOST_FRAME_LOCK) console.log("Emulating host frame-src 'none' via head meta");
let navigationRequests = 0;
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/navigation-check') {
    navigationRequests++;
    res.writeHead(204).end();
    return;
  }
  if (path === '/__kehto/config.json') {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(host.config));
    return;
  }
  if (path.startsWith('/__kehto/')) {
    try {
      res.setHeader('content-type', 'text/javascript; charset=utf-8');
      res.end(readFileSync(resolve(PAJA_DIST, path.slice('/__kehto/'.length))));
    } catch {
      res.statusCode = 404;
      res.end();
    }
    return;
  }
  res.setHeader('content-type', 'text/html');
  res.end(host.html);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
// Paja's Firewall asks before launch (kehto/web#336). Stand in for the user and allow each prompt for the session,
// the same driver Kehto's own browser tests use.
await page.addInitScript(() => {
  window.addEventListener('DOMContentLoaded', () => {
    const approve = () => {
      const dialog = document.querySelector('.kehto-approval-ui dialog[open]');
      const lifetime = dialog?.querySelector('select');
      if (!lifetime || ![...lifetime.options].some((option) => option.value === 'session')) return;
      const allow = [...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Allow');
      if (!allow) return;
      lifetime.value = 'session';
      lifetime.dispatchEvent(new Event('change', { bubbles: true }));
      allow.click();
    };
    new MutationObserver(approve).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    approve();
  }, { once: true });
});
let exitCode = 0;
const problem = (message) => { exitCode = 1; console.error(`PROBLEM: ${message}`); };

// NIP-5D §Identity. Only the embedding document can attest to its own policy.
// Chromium reports the enforcing policy for either a header or a head meta.
// A fallback directive or a source list allowing other URLs is insufficient.
const observeFrameLock = () => page.evaluateHandle(() => {
  const result = { blocked: false };
  document.addEventListener('securitypolicyviolation', (event) => {
    if (event.disposition !== 'enforce' || event.effectiveDirective !== 'frame-src') return;
    const directive = event.originalPolicy.split(';').find((part) => /^\s*frame-src(?:\s|$)/i.test(part));
    if (/^\s*frame-src\s+'none'\s*$/i.test(directive ?? '')) result.blocked = true;
  });
  return result;
});

// A local srcdoc fixture starts navigation during parsing, before its first load.
// No shell traffic or lab data is involved. Revocation cannot recall a request.
async function checkEarlyNavigation(mode) {
  navigationRequests = 0;
  await page.goto(url);
  const lock = await observeFrameLock();
  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.sandbox = 'allow-scripts';
    frame.srcdoc = `<script>location.replace("${location.origin}/navigation-check")</script>`;
    document.body.append(frame);
  });
  await page.waitForFunction((result) => result.blocked, lock, { timeout: 3000 }).catch(() => undefined);
  const { blocked } = await lock.jsonValue();
  console.log(`Pre-load navigation: host frame-src 'none' enforced=${blocked}, requests=${navigationRequests}`);
  if (!blocked || navigationRequests) problem(`[${mode}] expected host frame-src 'none' and zero pre-load requests`);
}

const findLabFrame = async (timeoutMs) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue;
      const found = await frame.evaluate(() => !!document.querySelector('[data-testid="security-lab"]')).catch(() => false);
      if (found) return frame;
    }
    await page.waitForTimeout(200);
  }
  return null;
};
const messageLog = () => page.evaluate(() => Array.from(document.querySelectorAll('#message-log [data-message-type]'))
  .map((entry) => `${entry.getAttribute('data-message-type')} ${(entry.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100)}`));
const loadLab = async () => {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.setInputFiles('#runtime-local-file', DIST);
  return findLabFrame(20000);
};
const readRows = (frame) => frame.evaluate(() => Array.from(document.querySelectorAll('[data-testid="probe-row"]')).map((row) => ({
  id: row.getAttribute('data-probe-id'),
  status: row.getAttribute('data-status'),
  observed: row.querySelector('[data-col="observed"]')?.textContent?.trim(),
  evidence: row.querySelector('[data-col="evidence"]')?.textContent?.trim(),
}))).catch(() => null);
/** Screenshot the lab frame with the first of `ids` scrolled to the top of its viewport. */
const shoot = async (frame, name, ids = []) => {
  if (!SCREENSHOT_DIR) return;
  await frame.evaluate((targets) => {
    const row = targets.map((id) => document.querySelector(id.startsWith('[') ? id : `[data-probe-id="${id}"]`)).find(Boolean);
    if (row) row.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, ids).catch(() => undefined);
  const element = await frame.frameElement();
  await element.screenshot({ path: resolve(SCREENSHOT_DIR, `${name}.png`) });
  console.log(`screenshot: ${name}.png`);
};

try {
  for (const mode of LOCK_MODES) {
    host = hostFor(mode);
    console.log(`\n##### Paja nested-context lock: ${mode} #####`);
    await checkEarlyNavigation(mode);
    const frame = await loadLab();
    if (!frame) {
      problem(`[${mode}] lab frame never appeared`);
      console.error(await messageLog());
      continue;
    }
    // Run all ends with data-run-state="done", after every non-destructive probe and every destructive precheck.
    await frame.waitForSelector('[data-testid="security-lab"][data-run-state="done"]', { timeout: 60000 }).catch(() => undefined);
    const rows = await readRows(frame);
    if (!rows) {
      problem(`[${mode}] lab frame vanished during run all (was the lab revoked?)`);
      console.error(await messageLog());
      continue;
    }
    console.log(`\n=== Paja runtime-pointer (srcdoc), lock ${mode}: ${rows.length} rows ===`);
    for (const row of rows) console.log(`${row.status.padEnd(8)} ${row.id.padEnd(30)} ${row.observed} :: ${row.evidence}`);
    for (const row of rows.filter((candidate) => candidate.status === 'fail')) problem(`[${mode}] probe ${row.id} failed: ${row.evidence}`);
    if (mode === 'on') {
      for (const row of rows.filter((candidate) => PREVENTION_IDS.includes(candidate.id) && candidate.status !== 'pass')) {
        problem(`[${mode}] ${row.id} is ${row.status} with the nested-context lock on: ${row.evidence}`);
      }
    }
    const revokedEarly = (await messageLog()).filter((line) => line.includes('paja.napplet.revoked'));
    if (revokedEarly.length) problem(`[${mode}] Paja revoked the lab during run all: ${revokedEarly.join(' | ')}`);
    await shoot(frame, `run-all-lock-${mode}-top`);
    await shoot(frame, `run-all-lock-${mode}-runtime`, ['webrtc.removed']);
    await shoot(frame, `run-all-lock-${mode}-adversarial`, ['child.prevent']);
    await shoot(frame, `run-all-lock-${mode}-destructive`, ['nested.hello.dropped']);
    if (DISABLED_DOMAINS.length) {
      const unavailable = rows.filter((row) => row.observed === 'Not runnable here').map((row) => row.id);
      console.log(`not runnable with ${DISABLED_DOMAINS.join(', ')} withheld: ${unavailable.join(', ') || 'none'}`);
      if (!unavailable.length) problem(`[${mode}] no probe was listed as not runnable with ${DISABLED_DOMAINS.join(', ')} withheld`);
      await shoot(frame, `run-all-lock-${mode}-unavailable`, ['[data-testid="unavailable-section"]']);
    }

    // Destructive probes: each one ends the session on a compliant shell, so
    // reload the host and the artifact before every id.
    for (const id of destructiveFor(mode)) {
      const fresh = await loadLab();
      if (!fresh) { problem(`[${mode}] lab frame did not come back before ${id}`); continue; }
      await fresh.waitForSelector(`[data-testid="run-probe-${id}"]:enabled`);
      const lock = id === 'frame.lock.blob' ? await observeFrameLock() : null;
      await fresh.click(`[data-testid="run-probe-${id}"]`).catch(() => undefined);
      await page.waitForTimeout(4000);
      const alive = await findLabFrame(500);
      const row = alive ? (await readRows(alive))?.find((candidate) => candidate.id === id) : null;
      const revocations = (await messageLog()).filter((line) => line.includes('paja.napplet.revoked'));
      const bannerSeen = (await Promise.all(page.frames().map((candidate) => candidate.evaluate((text) => document.body?.textContent?.includes(text) ?? false, BANNER).catch(() => false)))).some(Boolean);
      console.log(`\ndestructive ${id} [lock ${mode}]: frame alive=${!!alive}; row=${row ? `${row.status} ${row.observed} :: ${row.evidence}` : 'n/a'}; banner=${bannerSeen}; revocations=${JSON.stringify(revocations)}`);
      if (lock) {
        const { blocked } = await lock.jsonValue();
        console.log(`Post-load navigation: host frame-src 'none' enforced=${blocked}`);
        if (!blocked) problem(`[${mode}] ${id}: no enforced host frame-src 'none' violation, even if the shell revoked`);
      }
      if (alive) await shoot(alive, `destructive-lock-${mode}-${id}`, [id]);
      if (bannerSeen) problem(`[${mode}] ${id}: an unverified blob document is still rendering in the napplet frame`);
      if (alive) {
        if (row?.status !== 'pass' && !(lock && row?.status === 'warning')) problem(`[${mode}] lab still alive after ${id} (${row?.status ?? 'no row'}: ${row?.evidence ?? ''}); the shell did not revoke`);
      } else if (!revocations.some((line) => REVOCATION_REASON.test(line))) {
        problem(`[${mode}] ${id}: no NIP-5D revocation reason logged`);
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(exitCode === 0 ? '\nPAJA CHECK: OK' : '\nPAJA CHECK: FAILED');
process.exit(exitCode);
