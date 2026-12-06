/**
 * Stable napplet convention topics (`napplet:<archetype>/<intent>`) for INC.
 *
 * NAP-INC carries napplet-to-napplet messages only; the runtime never consumes
 * a topic itself, so there are no shell command topics here.
 *
 * @example
 * ```ts
 * emit(TOPICS.PROFILE_OPEN, { pubkey });
 * ```
 */
export const TOPICS = {
  NOTE_OPEN: 'napplet:note/open',
  PROFILE_OPEN: 'napplet:profile/open',
  DM_OPEN: 'napplet:dm/open',
} as const;

/** Key type for the TOPICS constant object. */
export type TopicKey = keyof typeof TOPICS;

/** Value type for the TOPICS constant object. */
export type TopicValue = (typeof TOPICS)[TopicKey];
