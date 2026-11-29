import { lazy, type ComponentType } from "react";

export type GameProps = {
  config: Record<string, unknown>;
  onComplete: (result: unknown) => void;
};

export const GAME_REGISTRY: Record<string, ComponentType<GameProps>> = {
  "challenge": lazy(() => import("./challenge")),
  "find-the-pair": lazy(() => import("./find-the-pair")),
  "standard-qset": lazy(() => import("./standard-qset")),
  "story-telling": lazy(() => import("./story-telling")),
  // engines is a shared library, not an entry point
};

const LEGACY_TYPE_ALIASES: Record<string, string> = {
  find_the_pair: "find-the-pair",
  try_to_guess: "challenge",
  tell_me_more: "story-telling",
  standard_qset: "standard-qset",
};

/** Maps legacy backend type identifiers to canonical frontend registry keys. */
export function resolveActivityTypeKey(type: string): string {
  const trimmed = type.trim();
  return LEGACY_TYPE_ALIASES[trimmed] ?? trimmed;
}

/**
 * Look up a game component by activity type. Returns null for unknown or empty
 * keys so callers can render a soft fallback instead of throwing or misrouting.
 */
export function getGameComponent(type: string): ComponentType<GameProps> | null {
  if (!type || !type.trim()) return null;
  const key = resolveActivityTypeKey(type);
  return Object.prototype.hasOwnProperty.call(GAME_REGISTRY, key)
    ? GAME_REGISTRY[key] ?? null
    : null;
}
