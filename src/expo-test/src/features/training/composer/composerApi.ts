import type { ApiRequest } from "../../auth/apiClient";
import type { GameModeId } from "../core/gameTypes";
import type { LocalizedText, ModuleSummary } from "../trainingApi";
import type {
  PublishedRewardTree,
  RewardTreeSubmodule,
} from "../hierarchicalTrainingApi";

export type ComposerExerciseType = "try_to_guess" | "tell_me_more" | "find_the_pair";

export type LibraryQuestionSpec = {
  id?: string;
  position: number;
  content: Record<string, unknown>;
  rewardCoins: number;
  isActive?: boolean;
};

export type LibraryQSetSummary = {
  id: string;
  libraryId: string;
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  defaultRewardCoins: number;
  questions: LibraryQuestionSpec[];
};

export type SubmoduleLibrarySummary = {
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
};

export type SubmoduleLibraryDetails = SubmoduleLibrarySummary & {
  qSets: LibraryQSetSummary[];
};

export type DraftQSetSpec = {
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  rewardCoins: number;
  questions?: LibraryQuestionSpec[];
};

export type ModuleVersionLink = {
  id: string;
  moduleVersionId: string;
  libraryId: string;
  position: number;
  rewardOverride: number | null;
  draftQSets: DraftQSetSpec[];
  library?: SubmoduleLibraryDetails;
};

export type DraftModuleVersion = {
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
};

export type PreviewRewardTreeResponse = PublishedRewardTree & {
  submodule: RewardTreeSubmodule | null;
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
};

export async function listSubmoduleLibrary(
  apiRequest: ApiRequest,
  filter: { exerciseType?: ComposerExerciseType; q?: string } = {},
): Promise<SubmoduleLibrarySummary[]> {
  const params = new URLSearchParams();
  if (filter.exerciseType) params.set("exercise_type", filter.exerciseType);
  if (filter.q?.trim()) params.set("q", filter.q.trim());
  const query = params.toString();
  const res = await apiRequest<{ data: SubmoduleLibrarySummary[] }>(
    `/api/v1/training/submodule-library${query ? `?${query}` : ""}`,
  );
  return res.data;
}

export async function getSubmoduleLibrary(
  apiRequest: ApiRequest,
  libraryId: string,
): Promise<SubmoduleLibraryDetails> {
  const res = await apiRequest<{ data: SubmoduleLibraryDetails }>(
    `/api/v1/training/submodule-library/${encodeURIComponent(libraryId)}`,
  );
  return res.data;
}

export async function createSubmoduleLibraryTemplate(
  apiRequest: ApiRequest,
  input: {
    slug: string;
    exercise_type: ComposerExerciseType;
    name: LocalizedText;
    instructions?: LocalizedText;
    icon_name?: string;
    default_reward_pool?: number;
  },
): Promise<SubmoduleLibraryDetails> {
  const res = await apiRequest<{ data: SubmoduleLibraryDetails }>(
    "/api/v1/training/submodule-library",
    { method: "POST", body: input },
  );
  return res.data;
}

export async function listComposerDrafts(apiRequest: ApiRequest): Promise<DraftModuleVersion[]> {
  const res = await apiRequest<{ data: DraftModuleVersion[] }>("/api/v1/training/composer/drafts");
  return res.data;
}

export async function createDraftVersion(
  apiRequest: ApiRequest,
  moduleId: string,
  body: {
    baseVersionId?: string;
    slug?: string;
    title?: LocalizedText;
    description?: LocalizedText;
    rewardCoins?: number;
  } = {},
): Promise<DraftModuleVersion> {
  const res = await apiRequest<{ data: DraftModuleVersion }>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions`,
    { method: "POST", body },
  );
  return res.data;
}

export async function listDraftLinks(
  apiRequest: ApiRequest,
  moduleId: string,
  versionId: string,
): Promise<ModuleVersionLink[]> {
  const res = await apiRequest<{ data: ModuleVersionLink[] }>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions/${encodeURIComponent(versionId)}/links`,
  );
  return res.data;
}

export async function addDraftLink(
  apiRequest: ApiRequest,
  moduleId: string,
  versionId: string,
  input: { library_id: string; position: number; reward_override?: number | null },
): Promise<ModuleVersionLink> {
  const res = await apiRequest<{ data: ModuleVersionLink }>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions/${encodeURIComponent(versionId)}/links`,
    { method: "POST", body: input },
  );
  return res.data;
}

export async function updateDraftLink(
  apiRequest: ApiRequest,
  moduleId: string,
  versionId: string,
  linkId: string,
  patch: {
    position?: number;
    reward_override?: number | null;
    draft_q_sets?: Array<{
      title: LocalizedText;
      difficulty_index: number;
      position: number;
      reward_coins: number;
      questions?: Array<{
        position: number;
        content: Record<string, unknown>;
        reward_coins: number;
        is_active?: boolean;
      }>;
    }>;
  },
): Promise<ModuleVersionLink> {
  const res = await apiRequest<{ data: ModuleVersionLink }>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions/${encodeURIComponent(versionId)}/links/${encodeURIComponent(linkId)}`,
    { method: "PUT", body: patch },
  );
  return res.data;
}

export async function removeDraftLink(
  apiRequest: ApiRequest,
  moduleId: string,
  versionId: string,
  linkId: string,
): Promise<void> {
  await apiRequest<void>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions/${encodeURIComponent(versionId)}/links/${encodeURIComponent(linkId)}`,
    { method: "DELETE" },
  );
}

export async function publishDraftVersion(
  apiRequest: ApiRequest,
  moduleId: string,
  versionId: string,
  rewardCoins?: number,
): Promise<ModuleSummary> {
  const res = await apiRequest<{ data: ModuleSummary }>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions/${encodeURIComponent(versionId)}/publish`,
    { method: "POST", body: rewardCoins !== undefined ? { rewardCoins } : {} },
  );
  return res.data;
}

export async function getDraftPreviewTree(
  apiRequest: ApiRequest,
  moduleId: string,
  versionId: string,
  submoduleId?: string,
): Promise<PreviewRewardTreeResponse> {
  const query = submoduleId ? `?submoduleId=${encodeURIComponent(submoduleId)}` : "";
  const res = await apiRequest<{ data: PreviewRewardTreeResponse }>(
    `/api/v1/training/modules/${encodeURIComponent(moduleId)}/versions/${encodeURIComponent(versionId)}/preview-tree${query}`,
  );
  return res.data;
}
