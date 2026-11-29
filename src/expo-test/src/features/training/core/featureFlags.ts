let registryFlagOverride: boolean | null = null;
let moduleComposerFlagOverride: boolean | null = null;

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

/**
 * Feature flag gating Module Composer UI routes and preview links.
 * Defaults to false until library backfill is verified; set
 * EXPO_PUBLIC_ENABLE_MODULE_COMPOSER=true to enable.
 */
export function isModuleComposerEnabled(): boolean {
  if (moduleComposerFlagOverride !== null) return moduleComposerFlagOverride;
  return process.env.EXPO_PUBLIC_ENABLE_MODULE_COMPOSER === "true";
}

export function setModuleComposerEnabledForTest(value: boolean | null): void {
  moduleComposerFlagOverride = value;
}
