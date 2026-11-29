import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "../shared/configuration/env.js";
import { healthRoutes } from "./http/routes/healthRoutes.js";
import { authRoutes } from "./http/routes/authRoutes.js";
import { notFoundHandler } from "./http/middleware/notFoundHandler.js";
import { errorHandler } from "./http/middleware/errorHandler.js";
import { accountRoutes } from "./http/routes/accountRoutes.js";
import { profileRoutes } from "./http/routes/profileRoutes.js";
import { securityRoutes } from "./http/routes/securityRoutes.js";
import { trainingContentRoutes } from "./http/routes/trainingContentRoutes.js";
import { mediaRoutes } from "./http/routes/mediaRoutes.js";
import { speechRoutes } from "./http/routes/speechRoutes.js";
import { walletRoutes } from "./http/routes/walletRoutes.js";
import { trainingSessionRoutes } from "./http/routes/trainingSessionRoutes.js";
import { trainingRewardRoutes } from "./http/routes/trainingRewardRoutes.js";
import { rewardedTrainingSessionRoutes } from "./http/routes/rewardedTrainingSessionRoutes.js";
import { submoduleLibraryRoutes } from "./http/routes/submoduleLibraryRoutes.js";
import { moduleComposerRoutes } from "./http/routes/moduleComposerRoutes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }));
  app.use(cors({
    origin: env.EXPO_WEB_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  }));
  app.use(express.json({ limit: "1mb" }));
  app.use("/health", healthRoutes);
  app.use("/api/v1", authRoutes);
  app.use("/api/v1/media", mediaRoutes);
  app.use("/api/v1", accountRoutes);
  app.use("/api/v1", profileRoutes);
  app.use("/api/v1", securityRoutes);
  app.use("/api/v1", trainingContentRoutes);
  app.use("/api/v1", speechRoutes);
  app.use("/api/v1", walletRoutes);
  app.use("/api/v1", trainingSessionRoutes);
  app.use("/api/v1", trainingRewardRoutes);
  app.use("/api/v1", rewardedTrainingSessionRoutes);
  app.use("/api/v1", submoduleLibraryRoutes);
  app.use("/api/v1", moduleComposerRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
