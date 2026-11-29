import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireActiveUser } from "../middleware/requireActiveUser.js";
import { requireModuleComposerEnabled } from "../middleware/requireModuleComposer.js";
import {
  addLibraryQSetController,
  createLibraryController,
  getLibraryController,
  listLibraryController,
} from "../controllers/moduleComposerController.js";

export const submoduleLibraryRoutes = Router();
submoduleLibraryRoutes.use(requireAuth, requireActiveUser, requireModuleComposerEnabled);
submoduleLibraryRoutes.get("/training/submodule-library", listLibraryController);
submoduleLibraryRoutes.get("/training/submodule-library/:libraryId", getLibraryController);
submoduleLibraryRoutes.post("/training/submodule-library", createLibraryController);
submoduleLibraryRoutes.post("/training/submodule-library/:libraryId/q-sets", addLibraryQSetController);
