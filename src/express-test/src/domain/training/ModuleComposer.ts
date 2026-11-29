import type { GameModeId } from "./TrainingGameMode.js";
import type { LocalizedText, PublishedModuleSummary } from "./TrainingContentRepository.js";

export type ComposerExerciseType = "try_to_guess" | "tell_me_more" | "find_the_pair";

const EXERCISE_TO_GAME_MODE: Record<ComposerExerciseType, GameModeId> = {
  find_the_pair: "find_the_pair",
  try_to_guess: "challenge",
  tell_me_more: "story_telling",
};

export function gameModeForExerciseType(exerciseType: ComposerExerciseType): GameModeId {
  return EXERCISE_TO_GAME_MODE[exerciseType];
}

export class ComposerError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly statusCode: number,
  ) {
    super(message);
    this.name = "ComposerError";
  }
}

export class ComposerNotFoundError extends ComposerError {
  constructor(message: string, code = "COMPOSER_NOT_FOUND") {
    super(message, code, 404);
  }
}

export class ComposerConflictError extends ComposerError {
  constructor(message: string, code = "COMPOSER_CONFLICT") {
    super(message, code, 409);
  }
}

export class ComposerValidationError extends ComposerError {
  constructor(message: string, code = "COMPOSER_VALIDATION_ERROR") {
    super(message, code, 400);
  }
}

export interface LibraryQuestionSpec {
  id?: string;
  position: number;
  content: Record<string, unknown>;
  rewardCoins: number;
  isActive?: boolean;
}

export interface LibraryQSetSummary {
  id: string;
  libraryId: string;
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  defaultRewardCoins: number;
  questions: LibraryQuestionSpec[];
}

export interface SubmoduleLibrarySummary {
  id: string;
  slug: string;
  exerciseType: ComposerExerciseType;
  gameMode: GameModeId;
  name: LocalizedText;
  instructions: LocalizedText;
  iconName: string;
  defaultRewardPool: number;
  isActive: boolean;
  qsetCount: number;
  usedByModuleCount: number;
}

export interface SubmoduleLibraryDetails extends SubmoduleLibrarySummary {
  qSets: LibraryQSetSummary[];
}

export interface CreateLibraryTemplateInput {
  slug: string;
  exerciseType: ComposerExerciseType;
  gameMode?: GameModeId;
  name: LocalizedText;
  instructions?: LocalizedText;
  iconName: string;
  defaultRewardPool: number;
}

export interface CreateLibraryQSetInput {
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  defaultRewardCoins?: number;
  questions?: LibraryQuestionSpec[];
}

export interface DraftQSetSpec {
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  rewardCoins: number;
  questions?: LibraryQuestionSpec[];
}

export interface ModuleVersionLink {
  id: string;
  moduleVersionId: string;
  libraryId: string;
  position: number;
  rewardOverride: number | null;
  draftQSets: DraftQSetSpec[];
  library?: SubmoduleLibraryDetails;
}

export interface DraftModuleVersion {
  id: string;
  moduleId: string;
  slug: string;
  versionNumber: number;
  status: "draft" | "published" | "archived";
  title: LocalizedText;
  description: LocalizedText;
  supportedLanguages: string[];
  rewardCoins: number;
  createdAt: string;
  linkCount?: number;
}

export interface DraftCompositionState {
  version: DraftModuleVersion;
  links: Array<ModuleVersionLink & { library: SubmoduleLibraryDetails }>;
}

export interface SubmoduleLibraryRepository {
  listLibrary(filter?: { exerciseType?: ComposerExerciseType; q?: string }): Promise<SubmoduleLibrarySummary[]>;
  getLibrary(libraryId: string): Promise<SubmoduleLibraryDetails | null>;
  createLibrary(input: CreateLibraryTemplateInput): Promise<SubmoduleLibraryDetails>;
  addLibraryQSet(libraryId: string, input: CreateLibraryQSetInput): Promise<LibraryQSetSummary>;
  listLibraryQSets(libraryId: string): Promise<LibraryQSetSummary[]>;
}

export interface ModuleComposerRepository {
  listDrafts(): Promise<DraftModuleVersion[]>;
  createDraftVersion(
    moduleId: string,
    input: {
      baseVersionId?: string;
      slug?: string;
      title?: LocalizedText;
      description?: LocalizedText;
      rewardCoins?: number;
    },
  ): Promise<DraftModuleVersion>;
  listLinks(versionId: string): Promise<ModuleVersionLink[]>;
  addLink(
    versionId: string,
    input: { libraryId: string; position: number; rewardOverride?: number | null },
  ): Promise<ModuleVersionLink>;
  updateLink(
    versionId: string,
    linkId: string,
    patch: { position?: number; rewardOverride?: number | null; draftQSets?: DraftQSetSpec[] },
  ): Promise<ModuleVersionLink>;
  removeLink(versionId: string, linkId: string): Promise<void>;
  getDraftComposition(moduleId: string, versionId: string): Promise<DraftCompositionState | null>;
  publishDraft(
    moduleId: string,
    versionId: string,
    resolvedModuleRewardCoins: number,
  ): Promise<PublishedModuleSummary>;
}
