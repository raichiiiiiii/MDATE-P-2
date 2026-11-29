import { env } from "../../../shared/configuration/env.js";
import { createFeatureFlagGuard } from "./featureFlagGuard.js";

export const requireModuleComposerEnabled = createFeatureFlagGuard(
  () => env.ENABLE_MODULE_COMPOSER,
);
