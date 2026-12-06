---
quick_id: 261206-oidc
slug: npm-trusted-publishing
date: 2026-12-06
---

# Publish to npm with trusted publishing (OIDC)

The `NPM_TOKEN` secret expired, so npm publishes have failed since 2026-11-25 (#368, #371, #373). Switch `.github/workflows/publish.yml` to OIDC: grant `id-token: write`, drop `NPM_TOKEN`/`NODE_AUTH_TOKEN` and setup-node's `registry-url` (its placeholder token would pre-empt OIDC), install npm 11. changesets/action v1 skips writing `~/.npmrc` when `NPM_TOKEN` is unset and OIDC is available. Each published package needs a trusted publisher (napplet/web, publish.yml) on npmjs.com, set with `npm trust github`.
