import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../../src/features/auth/AuthProvider";
import { Text } from "../../../src/shared/ui/native";
import TrainingStateCard from "../../../src/features/training/components/TrainingStateCard";
import { isModuleComposerEnabled } from "../../../src/features/training/core/featureFlags";
import {
  createDraftVersion,
  listComposerDrafts,
  type DraftModuleVersion,
} from "../../../src/features/training/composer/composerApi";
import { localize } from "../../../src/features/training/trainingApi";

function generateUuidV4(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export default function ComposerDraftsIndexRoute() {
  const router = useRouter();
  const { apiRequest } = useAuth();
  const [drafts, setDrafts] = useState<DraftModuleVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDrafts(await listComposerDrafts(apiRequest));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load module drafts.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    if (isModuleComposerEnabled()) {
      void load();
    } else {
      setLoading(false);
    }
  }, [load]);

  if (!isModuleComposerEnabled()) {
    return (
      <View style={styles.state}>
        <TrainingStateCard
          title="Module Composer disabled"
          message="Enable EXPO_PUBLIC_ENABLE_MODULE_COMPOSER=true to access the Module Composer."
        />
      </View>
    );
  }

  const handleCreateDraft = async () => {
    const titleText = newTitle.trim() || "New Composed Module";
    const moduleId = generateUuidV4();
    try {
      const draft = await createDraftVersion(apiRequest, moduleId, {
        title: { en: titleText, ms: titleText },
      });
      setNewTitle("");
      router.push(`/composer/${draft.moduleId}/${draft.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to create draft module.");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.content}>
        <Text style={styles.title}>Module Composer Drafts</Text>
        <View style={styles.createBox}>
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="New module title…"
            style={styles.input}
          />
          <Pressable accessibilityRole="button" onPress={() => void handleCreateDraft()} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Create draft</Text>
          </Pressable>
        </View>

        {loading ? (
          <TrainingStateCard title="Loading drafts…" loading />
        ) : error ? (
          <TrainingStateCard title="Drafts unavailable" message={error} actionLabel="Retry" onAction={() => void load()} />
        ) : drafts.length === 0 ? (
          <Text style={styles.empty}>No draft modules yet. Create one above to begin.</Text>
        ) : (
          drafts.map((draft) => (
            <Pressable
              key={draft.id}
              accessibilityRole="button"
              onPress={() => router.push(`/composer/${draft.moduleId}/${draft.id}`)}
              style={styles.card}
            >
              <Text style={styles.cardTitle}>{localize(draft.title, "en") || draft.slug}</Text>
              <Text style={styles.cardMeta}>
                v{draft.versionNumber} · {draft.linkCount ?? 0} linked submodules · {draft.rewardCoins} coins
              </Text>
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  state: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#F8FAFC" },
  page: { flexGrow: 1, padding: 20, backgroundColor: "#F8FAFC" },
  content: { width: "100%", maxWidth: 640, alignSelf: "center", gap: 14 },
  title: { color: "#172B4D", fontSize: 25, fontWeight: "800" },
  createBox: { gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  input: { borderWidth: 1.5, borderColor: "#CBD5E1", borderRadius: 10, padding: 10, backgroundColor: "#F8FAFC", fontSize: 15 },
  primaryButton: { minHeight: 46, borderRadius: 10, backgroundColor: "#174EA6", alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: "#DCE6F1", backgroundColor: "#FFFFFF", gap: 4 },
  cardTitle: { color: "#172B4D", fontSize: 17, fontWeight: "800" },
  cardMeta: { color: "#64748B", fontSize: 13 },
  empty: { color: "#64748B", fontSize: 15 },
});
