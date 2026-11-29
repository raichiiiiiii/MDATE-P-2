import {
  ComposerNotFoundError,
  type ComposerExerciseType,
  type CreateLibraryQSetInput,
  type CreateLibraryTemplateInput,
  type DraftCompositionState,
  type DraftModuleVersion,
  type DraftQSetSpec,
  type ModuleComposerRepository,
  type ModuleVersionLink,
  type SubmoduleLibraryDetails,
  type SubmoduleLibraryRepository,
} from "../../domain/training/ModuleComposer.js";
import {
  calculateModuleRewardTree,
  type RewardQSetInput,
  type RewardQuestionInput,
  type RewardSubmoduleInput,
} from "../../domain/training/RewardCalculator.js";
import type {
  PublishedRewardTree,
  TrainingRewardQSet,
  TrainingRewardSubmodule,
} from "../../domain/training/TrainingRewardRepository.js";
import type { PublishedModuleSummary } from "../../domain/training/TrainingContentRepository.js";

export interface PreviewRewardTreeResponse extends PublishedRewardTree {
  submodule: TrainingRewardSubmodule | null;
  moduleQuestionCount: number;
  suggestedRewardCoins: number;
  previewQuestionsById: Record<
    string,
    {
      qSetId: string;
      position: number;
      content: Record<string, unknown>;
    }
  >;
}

/**
 * Coordinates reusable submodule library authoring, draft module composition,
 * non-persisted reward-tree previews, and transactional publish materialization.
 */
export class ModuleComposerService {
  constructor(
    private readonly library: SubmoduleLibraryRepository,
    private readonly composer: ModuleComposerRepository,
  ) {}

  listLibrary(filter?: { exerciseType?: ComposerExerciseType; q?: string }) {
    return this.library.listLibrary(filter);
  }

  async getLibrary(libraryId: string): Promise<SubmoduleLibraryDetails> {
    const found = await this.library.getLibrary(libraryId);
    if (!found) {
      throw new ComposerNotFoundError("The submodule library template was not found.", "LIBRARY_TEMPLATE_NOT_FOUND");
    }
    return found;
  }

  createLibrary(input: CreateLibraryTemplateInput) {
    return this.library.createLibrary(input);
  }

  addLibraryQSet(libraryId: string, input: CreateLibraryQSetInput) {
    return this.library.addLibraryQSet(libraryId, input);
  }

  listDrafts() {
    return this.composer.listDrafts();
  }

  createDraftVersion(
    moduleId: string,
    input: {
      baseVersionId?: string;
      slug?: string;
      title?: Record<string, string>;
      description?: Record<string, string>;
      rewardCoins?: number;
    },
  ): Promise<DraftModuleVersion> {
    return this.composer.createDraftVersion(moduleId, input);
  }

  listLinks(versionId: string): Promise<ModuleVersionLink[]> {
    return this.composer.listLinks(versionId);
  }

  addLink(
    versionId: string,
    input: { libraryId: string; position: number; rewardOverride?: number | null },
  ): Promise<ModuleVersionLink> {
    return this.composer.addLink(versionId, input);
  }

  updateLink(
    versionId: string,
    linkId: string,
    patch: { position?: number; rewardOverride?: number | null; draftQSets?: DraftQSetSpec[] },
  ): Promise<ModuleVersionLink> {
    return this.composer.updateLink(versionId, linkId, patch);
  }

  removeLink(versionId: string, linkId: string): Promise<void> {
    return this.composer.removeLink(versionId, linkId);
  }

  async publish(
    moduleId: string,
    versionId: string,
    options: { rewardCoins?: number } = {},
  ): Promise<PublishedModuleSummary> {
    const composition = await this.composer.getDraftComposition(moduleId, versionId);
    if (!composition) {
      throw new ComposerNotFoundError("Module version was not found.", "VERSION_NOT_FOUND");
    }
    const suggested = this.computeSuggestedRewardCoins(composition);
    const resolvedModuleRewardCoins =
      options.rewardCoins ?? (suggested > 0 ? suggested : composition.version.rewardCoins);
    return this.composer.publishDraft(moduleId, versionId, resolvedModuleRewardCoins);
  }

  async previewRewardTree(
    moduleId: string,
    versionId: string,
    requestedSubmoduleId?: string,
  ): Promise<PreviewRewardTreeResponse> {
    const composition = await this.composer.getDraftComposition(moduleId, versionId);
    if (!composition) {
      throw new ComposerNotFoundError("Module version was not found.", "VERSION_NOT_FOUND");
    }

    const suggestedRewardCoins = this.computeSuggestedRewardCoins(composition);
    const effectiveModuleReward =
      suggestedRewardCoins > 0 ? suggestedRewardCoins : composition.version.rewardCoins;

    const submoduleInputs: RewardSubmoduleInput[] = [];
    const qSetInputs: RewardQSetInput[] = [];
    const questionInputs: RewardQuestionInput[] = [];
    const previewQuestionsById: PreviewRewardTreeResponse["previewQuestionsById"] = {};

    const qSetMeta = new Map<string, { submoduleId: string; title: Record<string, string>; position: number }>();

    const sortedLinks = [...composition.links].sort((a, b) => a.position - b.position);
    for (const link of sortedLinks) {
      // Use link.id as the preview submodule identifier so SubmoduleGameHostScreen
      // can load any linked submodule without persisted rows.
      const previewSubmoduleId = link.id;
      submoduleInputs.push({ id: previewSubmoduleId, moduleId: composition.version.id });

      let nextPosition = 0;
      for (const libSet of link.library.qSets) {
        const previewSetId = libSet.id;
        qSetInputs.push({
          id: previewSetId,
          submoduleId: previewSubmoduleId,
          difficulty: libSet.difficultyIndex,
          position: nextPosition,
        });
        qSetMeta.set(previewSetId, {
          submoduleId: previewSubmoduleId,
          title: libSet.title,
          position: nextPosition,
        });
        nextPosition += 1;

        for (const question of libSet.questions) {
          const previewQId = question.id ?? `${previewSetId}-q-${question.position}`;
          questionInputs.push({
            id: previewQId,
            qSetId: previewSetId,
            position: question.position,
            isActive: question.isActive ?? true,
          });
          previewQuestionsById[previewQId] = {
            qSetId: previewSetId,
            position: question.position,
            content: question.content,
          };
        }
      }

      const sortedDraftSets = [...link.draftQSets].sort((a, b) => a.position - b.position);
      for (const [draftIndex, draftSet] of sortedDraftSets.entries()) {
        const previewSetId = `${link.id}-draft-${draftIndex}`;
        qSetInputs.push({
          id: previewSetId,
          submoduleId: previewSubmoduleId,
          difficulty: draftSet.difficultyIndex,
          position: nextPosition,
        });
        qSetMeta.set(previewSetId, {
          submoduleId: previewSubmoduleId,
          title: draftSet.title,
          position: nextPosition,
        });
        nextPosition += 1;

        for (const question of draftSet.questions ?? []) {
          const previewQId = question.id ?? `${previewSetId}-q-${question.position}`;
          questionInputs.push({
            id: previewQId,
            qSetId: previewSetId,
            position: question.position,
            isActive: question.isActive ?? true,
          });
          previewQuestionsById[previewQId] = {
            qSetId: previewSetId,
            position: question.position,
            content: question.content,
          };
        }
      }
    }

    const calculated = calculateModuleRewardTree(
      {
        id: composition.version.id,
        moduleVersionId: composition.version.id,
        rewardCoins: effectiveModuleReward,
      },
      submoduleInputs,
      qSetInputs,
      questionInputs,
    );

    const calcSubmoduleById = new Map(calculated.submodules.map((item) => [item.id, item]));
    const submodules: TrainingRewardSubmodule[] = sortedLinks.map((link) => {
      const calcSub = calcSubmoduleById.get(link.id);
      const qSets: TrainingRewardQSet[] = (calcSub?.qSets ?? []).map((set) => ({
        id: set.id,
        title: qSetMeta.get(set.id)?.title ?? {},
        difficulty: set.difficulty,
        position: qSetMeta.get(set.id)?.position ?? set.position,
        fibonacciWeight: set.fibonacciWeight,
        questionCount: set.questionCount,
        inheritedRewardCoins: set.inheritedRewardCoins,
        questions: set.questions.map((q) => ({
          id: q.id,
          position: q.questionOrder,
          rewardCoins: q.rewardCoins,
        })),
      }));

      return {
        id: link.id,
        slug: `${link.library.slug}-${link.position}`,
        gameMode: link.library.gameMode,
        exerciseType: link.library.exerciseType,
        name: link.library.name,
        instructions: link.library.instructions,
        iconName: link.library.iconName,
        position: link.position,
        questionCount: calcSub?.questionCount ?? 0,
        inheritedRewardCoins: calcSub?.inheritedRewardCoins ?? (link.rewardOverride ?? link.library.defaultRewardPool),
        qSets,
      };
    });

    const selectedSubmodule =
      (requestedSubmoduleId
        ? submodules.find((item) => item.id === requestedSubmoduleId)
        : undefined) ??
      submodules[0] ??
      null;

    return {
      module: {
        id: composition.version.moduleId,
        versionId: composition.version.id,
        versionNumber: composition.version.versionNumber,
        slug: composition.version.slug,
        title: composition.version.title,
        rewardCoins: effectiveModuleReward,
      },
      questionCount: calculated.questionCount,
      allocatedCoins: calculated.allocatedCoins,
      unallocatedCoins: calculated.unallocatedCoins,
      submodules,
      submodule: selectedSubmodule,
      moduleQuestionCount: calculated.questionCount,
      suggestedRewardCoins,
      previewQuestionsById,
    };
  }

  private computeSuggestedRewardCoins(composition: DraftCompositionState): number {
    return composition.links.reduce(
      (sum, link) => sum + (link.rewardOverride ?? link.library.defaultRewardPool),
      0,
    );
  }
}
