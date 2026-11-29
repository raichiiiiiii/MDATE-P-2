import { moduleComposer } from "../../container.js";
import { createModuleComposerHandlers } from "./moduleComposerHandlers.js";

export const {
  listLibraryController,
  getLibraryController,
  createLibraryController,
  addLibraryQSetController,
  listDraftsController,
  createDraftVersionController,
  listLinksController,
  addLinkController,
  updateLinkController,
  removeLinkController,
  publishDraftController,
  previewTreeController,
} = createModuleComposerHandlers(moduleComposer);
