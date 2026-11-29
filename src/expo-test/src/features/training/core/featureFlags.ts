let registryFlagOverride: boolean | null = null;

/**
 * Feature flag controlling the descriptor-driven ActivitySelectorScreen path.
 * Defaults to true; set EXPO_PUBLIC_USE_ACTIVITY_REGISTRY=false to roll back.
 */
export function isActivityRegistryEnabled(): boolean {
  if (registryFlagOverride !== null) return registryFlagOverride;
  return process.env.EXPO_PUBLIC_USE_ACTIVITY_REGISTRY !== "false";
}

export function setActivityRegistryEnabledForTest(value: boolean | null): void {
  registryFlagOverride = value;
}
