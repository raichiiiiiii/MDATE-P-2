import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "../../../../shared/ui/native";
import { recordActivityLaunch } from "../../core/activityTelemetry";
import { localize, type Language, type QSetSummary } from "../../trainingApi";
import type { SubmoduleRewardResponse } from "../../hierarchicalTrainingApi";
import TrainingStateCard from "../../components/TrainingStateCard";

type ActivityLaunchPanelProps = {
  activityType: string;
  config: Record<string, unknown>;
  onComplete: (result: unknown) => void;
  defaultTitle: string;
};

/**
 * Shared launch panel rendered by registered game entry points from backend
 * ActivityDescriptor config without type-branching in ActivitySelectorScreen.
 */
export default function ActivityLaunchPanel({
  activityType,
  config,
  onComplete,
  defaultTitle,
}: ActivityLaunchPanelProps) {
  const language: Language = config.language === "ms" ? "ms" : "en";
  const submoduleId = typeof config.submoduleId === "string" ? config.submoduleId : "";
  const title = localize(config.title, language) || defaultTitle;
  const instructions = localize(config.instructions, language);
  const rewardDetails = (config.rewardDetails as SubmoduleRewardResponse | null | undefined) ?? null;
  const qSets = Array.isArray(config.qSets) ? (config.qSets as QSetSummary[]) : [];
  const setsLoading = config.setsLoading === true;
  const setsError = typeof config.setsError === "string" ? config.setsError : null;
  const onRetry = typeof config.onRetrySets === "function" ? (config.onRetrySets as () => void) : undefined;
  const onLaunch = typeof config.onLaunch === "function"
    ? (config.onLaunch as (targetSubmoduleId: string) => void)
    : undefined;
  const layout = config.layout === "paired-session" ? "paired-session" : "qset-list";

  const launch = (extra?: Record<string, unknown>) => {
    try {
      recordActivityLaunch(activityType, true);
      if (onLaunch && submoduleId) {
        onLaunch(submoduleId);
      }
      onComplete({ type: activityType, submoduleId, ...extra });
    } catch {
      recordActivityLaunch(activityType, false);
    }
  };

  const orderedSets = [...qSets].sort((left, right) => left.position - right.position);

  return (
    <View style={styles.container}>
      <View style={styles.instructionCard}>
        <Text style={styles.cardHeading}>
          {language === "ms" ? "Arahan aktiviti" : "Activity instructions"}
        </Text>
        <Text style={styles.titleText}>{title}</Text>
        <Text style={styles.instruction}>
          {instructions || (language === "ms"
            ? "Tiada arahan disediakan."
            : "No instructions are available for this activity yet.")}
        </Text>
      </View>

      <View style={styles.rewardCard}>
        <Text style={styles.rewardMode}>
          {rewardDetails?.submodule.gameMode.replace(/_/g, " ") ?? activityType.replace(/-/g, " ")}
        </Text>
        <Text style={styles.rewardValue}>
          {rewardDetails
            ? `🪙 ${rewardDetails.submodule.inheritedRewardCoins} coins`
            : "Reward allocation unavailable"}
        </Text>
        <Text style={styles.rewardHint}>
          {language === "ms" ? "Ganjaran aktiviti" : "Inherited activity reward"}
        </Text>
      </View>

      <View style={styles.setSection}>
        <Text style={styles.sectionTitle}>
          {language === "ms" ? "Pilih set latihan" : "Choose a practice set"}
        </Text>
        {setsLoading ? (
          <TrainingStateCard title="Loading practice sets…" loading />
        ) : setsError ? (
          <TrainingStateCard
            title="Practice sets couldn't be loaded"
            message={setsError}
            actionLabel="Try again"
            onAction={onRetry}
          />
        ) : orderedSets.length === 0 ? (
          <Text style={styles.emptyText}>
            {language === "ms"
              ? "Tiada set latihan diterbitkan untuk aktiviti ini."
              : "No practice sets have been published for this activity."}
          </Text>
        ) : layout === "paired-session" ? (
          (() => {
            const requiredSetCount = typeof config.requiredSetCount === "number" ? config.requiredSetCount : 2;
            const pairsPerSet = typeof config.pairsPerSet === "number" ? config.pairsPerSet : 5;
            const pairCount = typeof config.pairCount === "number"
              ? config.pairCount
              : requiredSetCount * pairsPerSet;
            const validPairedSets =
              orderedSets.length === requiredSetCount &&
              orderedSets.every((set, index) => set.position === index && set.questionCount === pairsPerSet);

            if (!validPairedSets) {
              return (
                <Text style={styles.emptyText}>
                  {language === "ms"
                    ? "Cari Pasangan memerlukan dua set terbitan dengan lima pasangan setiap satu."
                    : "Find the Pair requires two published sets with five pairs each."}
                </Text>
              );
            }

            return (
              <Pressable
                key={orderedSets[0]!.id}
                accessibilityRole="button"
                accessibilityLabel={
                  language === "ms"
                    ? "Mulakan sesi Cari Pasangan, dua set, sepuluh pasangan"
                    : "Start Find the Pair session, two sets, ten pairs"
                }
                onPress={() => launch({ qSetId: orderedSets[0]!.id })}
                style={({ pressed }) => [styles.setCard, pressed && styles.pressed]}
              >
                <View style={styles.setNumber}>
                  <Text style={styles.setNumberText}>{pairCount}</Text>
                </View>
                <View style={styles.setCopy}>
                  <Text style={styles.setTitle}>
                    {language === "ms" ? "Mulakan sesi" : "Start session"}
                  </Text>
                  <Text style={styles.setMeta}>
                    {language === "ms"
                      ? `${requiredSetCount} set · ${pairCount} pasangan · ${pairsPerSet} setiap set`
                      : `${requiredSetCount} sets · ${pairCount} pairs · ${pairsPerSet} per set`}
                  </Text>
                  <Text style={styles.setRewardMeta}>
                    {rewardDetails ? `🪙 ${rewardDetails.submodule.inheritedRewardCoins} activity coins` : ""}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={23} color="#64748B" />
              </Pressable>
            );
          })()
        ) : (
          orderedSets.map((set) => {
            const rewardSet = rewardDetails?.submodule.qSets.find((item) => item.id === set.id);
            return (
              <Pressable
                key={set.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${localize(set.title, language) || `Set ${set.position + 1}`}`}
                onPress={() => launch({ qSetId: set.id })}
                style={({ pressed }) => [styles.setCard, pressed && styles.pressed]}
              >
                <View style={styles.setNumber}>
                  <Text style={styles.setNumberText}>{set.position + 1}</Text>
                </View>
                <View style={styles.setCopy}>
                  <Text style={styles.setTitle}>
                    {localize(set.title, language) || `Set ${set.position + 1}`}
                  </Text>
                  <Text style={styles.setMeta}>
                    {language === "ms" ? "Tahap" : "Difficulty"} {set.difficultyIndex + 1}
                    {" · "}
                    {set.questionCount} {language === "ms" ? "soalan" : set.questionCount === 1 ? "question" : "questions"}
                  </Text>
                  <Text style={styles.setRewardMeta}>
                    {rewardSet ? `🪙 ${rewardSet.inheritedRewardCoins} coins · Fibonacci ${rewardSet.fibonacciWeight}` : ""}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={23} color="#64748B" />
              </Pressable>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  instructionCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    padding: 17,
    gap: 8,
  },
  cardHeading: { color: "#172B4D", fontSize: 16, lineHeight: 22, fontWeight: "800" },
  titleText: { color: "#174EA6", fontSize: 17, lineHeight: 23, fontWeight: "700" },
  instruction: { color: "#475569", fontSize: 16, lineHeight: 24 },
  rewardCard: {
    gap: 4,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5B84C",
    backgroundColor: "#FFF8E1",
  },
  rewardMode: { color: "#765600", fontSize: 14, fontWeight: "800", textTransform: "capitalize" },
  rewardValue: { color: "#4A3908", fontSize: 22, fontWeight: "900" },
  rewardHint: { color: "#765600", fontSize: 13 },
  setSection: { gap: 11, marginTop: 1 },
  sectionTitle: { color: "#172B4D", fontSize: 20, lineHeight: 28, fontWeight: "800" },
  emptyText: { color: "#64748B", fontSize: 16, lineHeight: 24 },
  setRewardMeta: { color: "#8A6500", fontSize: 14, lineHeight: 20, fontWeight: "700" },
  setCard: {
    minHeight: 80,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderColor: "#DFE7F0",
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  setNumber: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#EAF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  setNumberText: { color: "#174EA6", fontSize: 18, fontWeight: "800" },
  setCopy: { flex: 1, gap: 4 },
  setTitle: { color: "#172B4D", fontSize: 18, lineHeight: 24, fontWeight: "800" },
  setMeta: { color: "#64748B", fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.75 },
});
