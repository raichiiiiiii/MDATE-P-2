import { trainingContent } from "../../container.js";
import { env } from "../../../shared/configuration/env.js";
import { createTrainingContentHandlers } from "./trainingContentHandlers.js";

export const {
  listModulesController,
  getModuleController,
  listModuleActivitiesController,
  listQSetsController,
  getQSetController,
  getMediaController,
} = createTrainingContentHandlers(trainingContent, env.MEDIA_STORAGE_DIR);
