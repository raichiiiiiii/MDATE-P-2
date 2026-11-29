import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../auth/AuthProvider";
import { Text } from "../../../shared/ui/native";
import TrainingStateCard from "../components/TrainingStateCard";
import { localize } from "../trainingApi";
import { computeDraftSummary, mergeLinkQSets } from "./composerModel";
import { useComposerDraft } from "./hooks/useComposerDraft";

export default function PublishReviewScreen() {
  const { moduleId, versionId } = useLocalSearchParams<{ moduleId: string; versionId: string }>();
  const router = useRouter();
  const { apiRequest } = useAuth();
  const composer = useComposerDraft(apiRequest, moduleId, versionId);
  const [rewardOverride, setRewardOverride] = useState("");

  const summary = useMemo(() => computeDraftSummary(composer.links), [composer.links]);

  const handlePublish = async () => {
    const trimmed = rewardOverride.trim();
    const parsedReward = trimmed === "" ? undefined : Number(trimmed);
    if (parsedReward !== undefined && (Number.isNaN(parsedReward) || parsedReward < 0)) return;
    const published = await composer.publish(parsedReward);
    if (published && moduleId) {
      router.replace(`/modules/${moduleId}`);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="arrow-back" size={20} color="#174EA6" />
          <Text style={styles.backText}>Back to canvas</Text>
        </Pressable>

        <Text style={styles.title}>Publish Review</Text>

        {composer.error ? <Text style={styles.error}>{composer.error}</Text> : null}

        {composer.loading ? (
          <TrainingStateCard title="Preparing publish summary…" loading />
        ) : (
          <>
            <View style={styles.summaryCard}>
              <Text style={styles.metric}>Submodules: {summary.submoduleCount}</Text>
              <Text style={styles.metric}>
                QSets: {summary.totalQSetCount} ({summary.libraryQSetCount} library + {summary.draftQSetCount} draft-local)
              </Text>
              <Text style={styles.metric}>Suggested module reward: {summary.totalRewardCoins} coins</Text>
              <TextInput
                value={rewardOverride}
                onChangeText={setRewardOverride}
                keyboardType="numeric"
                placeholder={`Optional module reward override (default ${summary.totalRewardCoins})`}
                style={styles.input}
              />
            </View>

            {composer.links.map((link, index) => (
              <View key={link.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>
                  {index + 1}. {localize(link.library?.name, "en") || link.library?.slug}
                </Text>
                <Text style={styles.itemMeta}>
                  {mergeLinkQSets(link).length} QSets · {link.rewardOverride ?? link.library?.defaultRewardPool ?? 0} coins
                </Text>
              </View>
            ))}

            <Pressable
              accessibilityRole="button"
              disabled={composer.saving || composer.links.length === 0}
              onPress={() => void handlePublish()}
              style={[styles.primaryButton, (composer.saving || composer.links.length === 0) && styles.disabled]}
            >
              <Text style={styles.primaryButtonText}>
                {composer.saving ? "Publishing…" : "Publish module version"}
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, backgroundColor: "#F8FAFC" },
  content: { width: "100%", maxWidth: 640, alignSelf: "center", gap: 14 },
  backRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { color: "#174EA6", fontSize: 15, fontWeight: "700" },
  title: { color: "#172B4D", fontSize: 25, fontWeight: "800" },
  error: { color: "#B42318", fontSize: 14, fontWeight: "700" },
  summaryCard: { padding: 16, borderRadius: 16, borderWidth: 1.5, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", gap: 8 },
  metric: { color: "#172B4D", fontSize: 16, fontWeight: "700" },
  input: { borderWidth: 1.5, borderColor: "#CBD5E1", borderRadius: 10, padding: 10, backgroundColor: "#F8FAFC", fontSize: 14 },
  itemCard: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: "#DCE6F1", backgroundColor: "#FFFFFF", gap: 4 },
  itemTitle: { color: "#172B4D", fontSize: 16, fontWeight: "800" },
  itemMeta: { color: "#64748B", fontSize: 13 },
  primaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: "#174EA6", alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  disabled: { opacity: 0.45 },
});
