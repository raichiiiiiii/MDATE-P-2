import type { LocalizedText } from "../trainingApi";
import type { DraftQSetSpec, ModuleVersionLink } from "./composerApi";

export type MergedLinkQSet = {
  id: string;
  source: "library" | "draft";
  title: LocalizedText;
  difficultyIndex: number;
  position: number;
  rewardCoins: number;
};

/**
 * Merge library template QSets (first) with draft-local QSets (after, ordered
 * by position) so the canvas preview matches materialization order.
 */
export function mergeLinkQSets(link: ModuleVersionLink): MergedLinkQSet[] {
  const librarySets: MergedLinkQSet[] = (link.library?.qSets ?? []).map((set, index) => ({
    id: set.id,
    source: "library",
    title: set.title,
    difficultyIndex: set.difficultyIndex,
    position: index,
    rewardCoins: set.defaultRewardCoins,
  }));

  const sortedDraft = [...link.draftQSets].sort((left, right) => left.position - right.position);
  const draftSets: MergedLinkQSet[] = sortedDraft.map((set, index) => ({
    id: `draft-${link.id}-${index}`,
    source: "draft",
    title: set.title,
    difficultyIndex: set.difficultyIndex,
    position: librarySets.length + index,
    rewardCoins: set.rewardCoins,
  }));

  return [...librarySets, ...draftSets];
}

export type ReorderUpdate = {
  linkId: string;
  position: number;
};

/**
 * Reorder links by moving `fromIndex` to `toIndex` and returning the updated
 * link array plus only the PUT updates whose positions changed.
 */
export function reorderComposerLinks(
  links: ModuleVersionLink[],
  fromIndex: number,
  toIndex: number,
): { reordered: ModuleVersionLink[]; updates: ReorderUpdate[] } {
  const sorted = [...links].sort((a, b) => a.position - b.position);
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= sorted.length ||
    toIndex >= sorted.length ||
    fromIndex === toIndex
  ) {
    return { reordered: sorted, updates: [] };
  }

  const next = [...sorted];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);

  const updates: ReorderUpdate[] = [];
  const reordered = next.map((item, idx) => {
    if (item.position !== idx) {
      updates.push({ linkId: item.id, position: idx });
    }
    return { ...item, position: idx };
  });

  return { reordered, updates };
}

export function serializeDraftQSets(qSets: DraftQSetSpec[]) {
  return qSets.map((set) => ({
    title: set.title,
    difficulty_index: set.difficultyIndex,
    position: set.position,
    reward_coins: set.rewardCoins,
    questions: (set.questions ?? []).map((q) => ({
      position: q.position,
      content: q.content,
      reward_coins: q.rewardCoins,
      is_active: q.isActive ?? true,
    })),
  }));
}

export function computeDraftSummary(links: ModuleVersionLink[]): {
  submoduleCount: number;
  libraryQSetCount: number;
  draftQSetCount: number;
  totalQSetCount: number;
  totalRewardCoins: number;
} {
  let libraryQSetCount = 0;
  let draftQSetCount = 0;
  let totalRewardCoins = 0;

  for (const link of links) {
    libraryQSetCount += link.library?.qSets.length ?? 0;
    draftQSetCount += link.draftQSets.length;
    totalRewardCoins += link.rewardOverride ?? link.library?.defaultRewardPool ?? 0;
  }

  return {
    submoduleCount: links.length,
    libraryQSetCount,
    draftQSetCount,
    totalQSetCount: libraryQSetCount + draftQSetCount,
    totalRewardCoins,
  };
}
