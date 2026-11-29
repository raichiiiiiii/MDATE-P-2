import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../auth/AuthProvider";
import { usePatientPreferences } from "../../../shared/theme/PatientPreferencesContext";
import type { ActivityDescriptor } from "../activityDescriptor";
import { activityDescriptorFromLegacySubmodule } from "../activityDescriptor";
import { isActivityRegistryEnabled } from "../core/featureFlags";
import {
  getSubmoduleRewardTree,
  type SubmoduleRewardResponse,
} from "../hierarchicalTrainingApi";
import {
  getModule,
  getModuleActivities,
  getSubmoduleQSets,
  localize,
  type ModuleDetails,
  type QSetSummary,
} from "../trainingApi";

export function useActivitySelector() {
  const { moduleId } = useLocalSearchParams<{ moduleId: string }>();
  const router = useRouter();
  const { getAuthHeaders, apiRequest } = useAuth();
  const { language, setLanguage } = usePatientPreferences();

  const [module, setModule] = useState<ModuleDetails | null>(null);
  const [activities, setActivities] = useState<ActivityDescriptor[]>([]);
  const [activityIndex, setActivityIndex] = useState(0);
  const [practiceSets, setPracticeSets] = useState<QSetSummary[]>([]);
  const [rewardDetails, setRewardDetails] = useState<SubmoduleRewardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [setsLoading, setSetsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setsError, setSetsError] = useState<string | null>(null);

  const loadModule = useCallback(async () => {
    if (!moduleId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getModule(moduleId, getAuthHeaders);
      const descriptors = isActivityRegistryEnabled()
        ? await getModuleActivities(moduleId, getAuthHeaders).catch(
            () => result.activities ?? result.submodules.map(activityDescriptorFromLegacySubmodule),
          )
        : result.submodules.map(activityDescriptorFromLegacySubmodule);
      setModule(result);
      setActivities(descriptors);
      setActivityIndex(0);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "We couldn't load this module.");
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, moduleId]);

  useEffect(() => {
    void loadModule();
  }, [loadModule]);

  const activeActivity = activities[activityIndex];
  const activeActivityId = activeActivity?.id;

  const loadPracticeSets = useCallback(async (submoduleId: string) => {
    setSetsLoading(true);
    setSetsError(null);
    setPracticeSets([]);
    try {
      const result = await getSubmoduleQSets(submoduleId, getAuthHeaders);
      setPracticeSets(result?.qSets ?? []);
    } catch (loadError) {
      setSetsError(loadError instanceof Error ? loadError.message : "We couldn't load the practice sets.");
    } finally {
      setSetsLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    if (activeActivityId) void loadPracticeSets(activeActivityId);
  }, [activeActivityId, loadPracticeSets]);

  useEffect(() => {
    let current = true;
    setRewardDetails(null);
    if (activeActivityId) {
      void getSubmoduleRewardTree(apiRequest, activeActivityId)
        .then((result) => { if (current) setRewardDetails(result); })
        .catch(() => { if (current) setRewardDetails(null); });
    }
    return () => { current = false; };
  }, [activeActivityId, apiRequest]);

  const visibleActivities = useMemo(() => {
    if (!activeActivity) return [];
    return [
      {
        ...activeActivity,
        config: {
          ...activeActivity.config,
          submoduleId: activeActivity.id,
          language,
          qSets: practiceSets,
          setsLoading,
          setsError,
          rewardDetails,
          onRetrySets: () => {
            if (activeActivityId) void loadPracticeSets(activeActivityId);
          },
          onLaunch: (targetId: string) => router.push(`/submodules/${targetId}`),
        },
      },
    ];
  }, [
    activeActivity,
    activeActivityId,
    language,
    loadPracticeSets,
    practiceSets,
    rewardDetails,
    router,
    setsError,
    setsLoading,
  ]);

  const move = (direction: -1 | 1) => {
    if (activities.length < 2) return;
    setActivityIndex((current) => (current + direction + activities.length) % activities.length);
  };

  return {
    visibleActivities,
    onComplete: (_result: unknown) => {},
    shellProps: {
      language,
      onToggleLanguage: () => setLanguage(language === "en" ? "ms" : "en"),
      onBack: () => router.back(),
      loading,
      error,
      onRetry: () => void loadModule(),
      moduleTitle: module ? localize(module.title, language) : "",
      hasActivities: activities.length > 0,
      activityTitle: activeActivity
        ? localize(activeActivity.config.title ?? activeActivity.name, language) || activeActivity.slug || activeActivity.type
        : "",
      activityPosition: `${activityIndex + 1} / ${activities.length}`,
      canMove: activities.length >= 2,
      onMove: move,
      iconName: typeof activeActivity?.config.iconName === "string"
        ? activeActivity.config.iconName
        : activeActivity?.iconName ?? "puzzle",
    },
  };
}
