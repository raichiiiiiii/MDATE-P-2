import { resolve } from "node:path";
import type { Request, RequestHandler, Response } from "express";

import type { TrainingContentService } from "../../../application/training/TrainingContentService.js";
import type { ActivityPolicyContext } from "../../../domain/training/ActivityDescriptor.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Express 5 parameter typings may allow repeated parameters as string[]. */
function getSingleParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

function validId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function invalidId(res: Parameters<RequestHandler>[1], label: string) {
  res.status(400).json({
    error: "invalid_id",
    message: `${label} must be a valid UUID.`,
  });
}

export function extractActivityPolicyContext(req: Request, res: Response): ActivityPolicyContext {
  const clientVersion = req.header("x-client-version")?.trim() || undefined;
  const userId = typeof res.locals.userId === "string" ? res.locals.userId : undefined;
  return {
    ...(userId ? { userId } : {}),
    ...(clientVersion ? { clientVersion } : {}),
  };
}

export function createTrainingContentHandlers(
  service: TrainingContentService,
  mediaStorageDir: string,
) {
  const listModulesController: RequestHandler = async (_req, res, next) => {
    try {
      res.json({ data: await service.listPublishedModules() });
    } catch (error) {
      next(error);
    }
  };

  const getModuleController: RequestHandler = async (req, res, next) => {
    const moduleId = getSingleParam(req.params.moduleId);
    if (moduleId === null || !validId(moduleId)) {
      invalidId(res, "moduleId");
      return;
    }
    try {
      const module = await service.getPublishedModule(
        moduleId,
        extractActivityPolicyContext(req, res),
      );
      if (!module) {
        res.status(404).json({ error: "module_not_found", message: "The published module was not found." });
        return;
      }
      res.json({ data: module });
    } catch (error) {
      next(error);
    }
  };

  const listModuleActivitiesController: RequestHandler = async (req, res, next) => {
    const moduleId = getSingleParam(req.params.moduleId);
    if (moduleId === null || !validId(moduleId)) {
      invalidId(res, "moduleId");
      return;
    }
    try {
      const activities = await service.listModuleActivities(
        moduleId,
        extractActivityPolicyContext(req, res),
      );
      if (!activities) {
        res.status(404).json({ error: "module_not_found", message: "The published module was not found." });
        return;
      }
      res.json({ data: activities });
    } catch (error) {
      next(error);
    }
  };

  const listQSetsController: RequestHandler = async (req, res, next) => {
    const submoduleId = getSingleParam(req.params.submoduleId);
    if (submoduleId === null || !validId(submoduleId)) {
      invalidId(res, "submoduleId");
      return;
    }
    try {
      const result = await service.listQSets(submoduleId);
      if (!result) {
        res.status(404).json({ error: "submodule_not_found", message: "The published exercise type was not found." });
        return;
      }
      res.json({ data: result });
    } catch (error) {
      next(error);
    }
  };

  const getQSetController: RequestHandler = async (req, res, next) => {
    const qSetId = getSingleParam(req.params.qSetId);
    if (qSetId === null || !validId(qSetId)) {
      invalidId(res, "qSetId");
      return;
    }
    try {
      const qSet = await service.getQSet(qSetId);
      if (!qSet) {
        res.status(404).json({ error: "q_set_not_found", message: "The published practice set was not found." });
        return;
      }
      res.json({
        data: {
          ...qSet,
          questions: qSet.questions.map((question) => ({
            ...question,
            media: question.media.map((media) => ({
              ...media,
              url: `/api/v1/media/${media.id}`,
            })),
          })),
        },
      });
    } catch (error) {
      next(error);
    }
  };

  const getMediaController: RequestHandler = async (req, res, next) => {
    const assetId = getSingleParam(req.params.assetId);
    if (assetId === null || !validId(assetId)) {
      invalidId(res, "assetId");
      return;
    }
    try {
      const asset = await service.getMediaAsset(assetId);
      if (!asset) {
        res.status(404).json({ error: "media_not_found", message: "The published media asset was not found." });
        return;
      }

      res.type(asset.mimeType);
      res.setHeader("Cache-Control", "public, max-age=3600");
      // Helmet defaults to same-origin resource policy; published generic
      // images must be displayable from Expo Web on a different local port.
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.sendFile(asset.storageKey, {
        root: resolve(mediaStorageDir),
        dotfiles: "deny",
      }, (error) => {
        if (!error || res.headersSent) return;
        const status = (error as NodeJS.ErrnoException).code === "ENOENT" ? 404 : 500;
        if (status === 404) {
          res.status(404).json({ error: "media_file_missing", message: "The media file is unavailable." });
          return;
        }
        next(error);
      });
    } catch (error) {
      next(error);
    }
  };

  return {
    listModulesController,
    getModuleController,
    listModuleActivitiesController,
    listQSetsController,
    getQSetController,
    getMediaController,
  };
}
