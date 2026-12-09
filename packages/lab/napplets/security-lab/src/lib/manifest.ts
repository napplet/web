// Manifest declarations shared between the build (vite.config.ts) and the
// runtime probes, so the probes can never drift from what the signed manifest
// actually says.

/** NIP-5D `d` tag (named napplet, kind 35129). */
export const NAPPLET_ID = 'security-lab';

/**
 * `R` tags: none. A shell missing an `R` domain SHOULD reject the napplet
 * (NIP-5D §Required and Optional Capabilities), and the lab is meant to load in
 * as many shells as possible, so every domain is optional and a probe whose
 * domains are absent is shown as not runnable instead.
 */
export const REQUIRED_DOMAINS = [] as const;

/** `O` tags: NAP domains the runtime probes use when the shell exposes them. */
export const OPTIONAL_DOMAINS = ['identity', 'relay', 'inc', 'storage', 'resource', 'theme'] as const;

export const NAPPLET_TITLE = 'Security Lab';
export const NAPPLET_DESCRIPTION =
  'Probes the sandbox, CSP, namespace and runtime boundaries of the NIP-5D shell hosting it.';
