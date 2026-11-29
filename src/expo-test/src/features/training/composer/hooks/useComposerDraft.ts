import { useCallback, useEffect, useState } from "react";
import type { ApiRequest } from "../../../auth/apiClient";
import {
  addDraftLink,
  listDraftLinks,
  publishDraftVersion,
  removeDraftLink,
  updateDraftLink,
  type DraftQSetSpec,
  type ModuleVersionLink,
} from "../composerApi";
import { reorderComposerLinks, serializeDraftQSets } from "../composerModel";

export function useComposerDraft(
  apiRequest: ApiRequest,
  moduleId: string | undefined,
  versionId: string | undefined,
) {
  const [links, setLinks] = useState<ModuleVersionLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!moduleId || !versionId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await listDraftLinks(apiRequest, moduleId, versionId);
      setLinks([...result].sort((a, b) => a.position - b.position));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load draft links.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, moduleId, versionId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addLibraryTemplate = useCallback(async (libraryId: string, rewardOverride?: number | null) => {
    if (!moduleId || !versionId) return;
    setSaving(true);
    setError(null);
    const nextPosition = links.reduce((max, item) => Math.max(max, item.position), -1) + 1;
    try {
      const created = await addDraftLink(apiRequest, moduleId, versionId, {
        library_id: libraryId,
        position: nextPosition,
        reward_override: rewardOverride ?? null,
      });
      setLinks((current) => [...current, created].sort((a, b) => a.position - b.position));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to add library submodule.");
    } finally {
      setSaving(false);
    }
  }, [apiRequest, links, moduleId, versionId]);

  const reorder = useCallback(async (fromIndex: number, toIndex: number) => {
    if (!moduleId || !versionId) return;
    const previous = links;
    const { reordered, updates } = reorderComposerLinks(links, fromIndex, toIndex);
    if (updates.length === 0) return;

    setLinks(reordered);
    setSaving(true);
    setError(null);
    try {
      // Shift via a non-conflicting temporary position when swapping adjacent rows.
      for (const [step, update] of updates.entries()) {
        await updateDraftLink(apiRequest, moduleId, versionId, update.linkId, {
          position: 10000 + step,
        });
      }
      for (const update of updates) {
        await updateDraftLink(apiRequest, moduleId, versionId, update.linkId, {
          position: update.position,
        });
      }
    } catch (cause) {
      setLinks(previous);
      setError(cause instanceof Error ? cause.message : "Failed to reorder submodules.");
    } finally {
      setSaving(false);
    }
  }, [apiRequest, links, moduleId, versionId]);

  const setRewardOverride = useCallback(async (linkId: string, rewardOverride: number | null) => {
    if (!moduleId || !versionId) return;
    const previous = links;
    setLinks((current) => current.map((item) => (item.id === linkId ? { ...item, rewardOverride } : item)));
    setSaving(true);
    setError(null);
    try {
      const updated = await updateDraftLink(apiRequest, moduleId, versionId, linkId, {
        reward_override: rewardOverride,
      });
      setLinks((current) => current.map((item) => (item.id === linkId ? updated : item)));
    } catch (cause) {
      setLinks(previous);
      setError(cause instanceof Error ? cause.message : "Failed to update reward override.");
    } finally {
      setSaving(false);
    }
  }, [apiRequest, links, moduleId, versionId]);

  const addDraftQSet = useCallback(async (linkId: string, spec: Omit<DraftQSetSpec, "position">) => {
    if (!moduleId || !versionId) return;
    const target = links.find((item) => item.id === linkId);
    if (!target) return;
    const nextDraftSets: DraftQSetSpec[] = [
      ...target.draftQSets,
      { ...spec, position: target.draftQSets.length },
    ];
    const previous = links;
    setLinks((current) => current.map((item) => (item.id === linkId ? { ...item, draftQSets: nextDraftSets } : item)));
    setSaving(true);
    setError(null);
    try {
      const updated = await updateDraftLink(apiRequest, moduleId, versionId, linkId, {
        draft_q_sets: serializeDraftQSets(nextDraftSets),
      });
      setLinks((current) => current.map((item) => (item.id === linkId ? updated : item)));
    } catch (cause) {
      setLinks(previous);
      setError(cause instanceof Error ? cause.message : "Failed to add draft QSet.");
    } finally {
      setSaving(false);
    }
  }, [apiRequest, links, moduleId, versionId]);

  const remove = useCallback(async (linkId: string) => {
    if (!moduleId || !versionId) return;
    const previous = links;
    setLinks((current) => current.filter((item) => item.id !== linkId));
    setSaving(true);
    setError(null);
    try {
      await removeDraftLink(apiRequest, moduleId, versionId, linkId);
    } catch (cause) {
      setLinks(previous);
      setError(cause instanceof Error ? cause.message : "Failed to remove submodule.");
    } finally {
      setSaving(false);
    }
  }, [apiRequest, links, moduleId, versionId]);

  const publish = useCallback(async (rewardCoins?: number) => {
    if (!moduleId || !versionId) return null;
    setSaving(true);
    setError(null);
    try {
      const published = await publishDraftVersion(apiRequest, moduleId, versionId, rewardCoins);
      await reload();
      return published;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to publish module.");
      return null;
    } finally {
      setSaving(false);
    }
  }, [apiRequest, moduleId, reload, versionId]);

  return {
    links,
    loading,
    saving,
    error,
    reload,
    addLibraryTemplate,
    reorder,
    setRewardOverride,
    addDraftQSet,
    remove,
    publish,
  };
}
