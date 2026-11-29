import type { RequestHandler } from "express";

export function createFeatureFlagGuard(isEnabled: () => boolean): RequestHandler {
  return (_req, res, next) => {
    if (!isEnabled()) {
      res.status(404).json({
        error: "FEATURE_DISABLED",
        message: "Module Composer is not enabled in this environment.",
      });
      return;
    }
    next();
  };
}
