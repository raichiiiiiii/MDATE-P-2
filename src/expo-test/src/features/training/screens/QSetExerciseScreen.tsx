import { useCallback, useEffect, useState, type ComponentType } from "react";
import { View, StyleSheet } from "react-native";
import { useLocalSearchParams } from "expo-router";

import { useAuth } from "../../auth/AuthProvider";
import { usePatientPreferences } from "../../../shared/theme/PatientPreferencesContext";
import TrainingStateCard from "../components/TrainingStateCard";
import UnsupportedActivity from "../components/UnsupportedActivity";
import { getQSet, type QSetDetails } from "../trainingApi";
import { findGameMode } from "../core/gameRegistry";
import ChallengeScreen from "./ChallengeScreen";
import FindThePairSessionScreen from "./FindThePairSessionScreen";

const LEGACY_QSET_SCREENS: Record<string, ComponentType<{ initialQSet: QSetDetails }>> = {
  find_the_pair: ({ initialQSet }) => <FindThePairSessionScreen initialQSet={initialQSet} />,
  challenge: () => <ChallengeScreen />,
  story_telling: () => <ChallengeScreen />,
  standard_qset: () => <ChallengeScreen />,
};

const EXERCISE_TO_MODE: Record<string, string> = {
  find_the_pair: "find_the_pair",
  try_to_guess: "challenge",
  tell_me_more: "story_telling",
};

export default function QSetExerciseScreen() {
  const { qSetId, gameMode } = useLocalSearchParams<{ qSetId: string; gameMode?: string }>();
  const { getAuthHeaders } = useAuth();
  const { language } = usePatientPreferences();
  const [initialQSet, setInitialQSet] = useState<QSetDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!qSetId) {
      setError("The practice-set identifier is missing.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setInitialQSet(await getQSet(qSetId, getAuthHeaders));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "We couldn't load this practice set.");
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, qSetId]);

  useEffect(() => { void load(); }, [load]);

  if (loading) {
    return <View style={styles.statePage}><TrainingStateCard title={language === "ms" ? "Memuatkan latihan…" : "Loading practice…"} loading /></View>;
  }
  if (error || !initialQSet) {
    return (
      <View style={styles.statePage}>
        <TrainingStateCard
          title={language === "ms" ? "Latihan tidak dapat dimuatkan" : "This practice couldn't be loaded"}
          message={error ?? "The practice set was not found."}
          actionLabel={language === "ms" ? "Cuba lagi" : "Try again"}
          onAction={() => void load()}
        />
      </View>
    );
  }

  const inferredMode = gameMode || EXERCISE_TO_MODE[initialQSet.submodule.exerciseType] || "challenge";
  const mode = findGameMode(inferredMode);
  const Screen = mode ? LEGACY_QSET_SCREENS[mode.modeId] : undefined;
  if (!Screen) {
    return <View style={styles.statePage}><UnsupportedActivity type={inferredMode} /></View>;
  }
  return <Screen initialQSet={initialQSet} />;
}

const styles = StyleSheet.create({
  statePage: { flexGrow: 1, justifyContent: "center", padding: 20, backgroundColor: "#F8FAFC" },
});
