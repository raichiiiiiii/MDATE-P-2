import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireActiveUser } from "../middleware/requireActiveUser.js";
import { requireModuleComposerEnabled } from "../middleware/requireModuleComposer.js";
import {
  addLinkController,
  createDraftVersionController,
  listDraftsController,
  listLinksController,
  previewTreeController,
  publishDraftController,
  removeLinkController,
  updateLinkController,
} from "../controllers/moduleComposerController.js";

export const moduleComposerRoutes = Router();
moduleComposerRoutes.use(requireAuth, requireActiveUser, requireModuleComposerEnabled);
moduleComposerRoutes.get("/training/composer/drafts", listDraftsController);
moduleComposerRoutes.post("/training/modules/:moduleId/versions", createDraftVersionController);
moduleComposerRoutes.get("/training/modules/:moduleId/versions/:versionId/links", listLinksController);
moduleComposerRoutes.post("/training/modules/:moduleId/versions/:versionId/links", addLinkController);
moduleComposerRoutes.put("/training/modules/:moduleId/versions/:versionId/links/:linkId", updateLinkController);
moduleComposerRoutes.delete("/training/modules/:moduleId/versions/:versionId/links/:linkId", removeLinkController);
moduleComposerRoutes.post("/training/modules/:moduleId/versions/:versionId/publish", publishDraftController);
moduleComposerRoutes.get("/training/modules/:moduleId/versions/:versionId/preview-tree", previewTreeController);
