import type {
  ActivityDescriptor,
  ActivityPolicyContext,
} from "../../domain/training/ActivityDescriptor.js";
import type {
  PublishedModuleDetails,
  TrainingContentRepository,
} from "../../domain/training/TrainingContentRepository.js";
import { ActivityPolicyService } from "./ActivityPolicyService.js";

/** Small application boundary for read-only published training content. */
export class TrainingContentService {
  constructor(
    private readonly content: TrainingContentRepository,
    private readonly activityPolicy: ActivityPolicyService = new ActivityPolicyService(),
  ) {}

  listPublishedModules() {
    return this.content.listPublishedModules();
  }

  async getPublishedModule(
    moduleId: string,
    context: ActivityPolicyContext = {},
  ): Promise<PublishedModuleDetails | null> {
    const module = await this.content.getPublishedModuleById(moduleId);
    if (!module) return null;
    const activities = this.activityPolicy.evaluateModuleActivities(module, context);
    return { ...module, activities };
  }

  async listModuleActivities(
    moduleId: string,
    context: ActivityPolicyContext = {},
  ): Promise<ActivityDescriptor[] | null> {
    const module = await this.content.getPublishedModuleById(moduleId);
    if (!module) return null;
    return this.activityPolicy.evaluateModuleActivities(module, context);
  }

  listQSets(submoduleId: string) {
    return this.content.listQSetsBySubmoduleId(submoduleId);
  }

  getQSet(qSetId: string) {
    return this.content.getPublishedQSetById(qSetId);
  }

  getMediaAsset(assetId: string) {
    return this.content.getPublishedMediaAssetById(assetId);
  }
}
