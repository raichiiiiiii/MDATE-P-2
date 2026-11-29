import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "../../auth/AuthProvider";
import { Text } from "../../../shared/ui/native";
import TrainingStateCard from "../components/TrainingStateCard";
import { isModuleComposerEnabled } from "../core/featureFlags";
import { localize } from "../trainingApi";
import { mergeLinkQSets } from "./composerModel";
import { useComposerDraft } from "./hooks/useComposerDraft";
import LibraryBrowserScreen from "./LibraryBrowserScreen";

export default function ModuleDraftCanvasScreen() {
  const { moduleId, versionId } = useLocalSearchParams<{ moduleId: string; versionId: string }>();
  const router = useRouter();
  const { apiRequest } = useAuth();
  const composer = useComposerDraft(apiRequest, moduleId, versionId);

  const [browsingLibrary, setBrowsingLibrary] = useState(false);
  const [editingRewardLinkId, setEditingRewardLinkId] = useState<string | null>(null);
  const [rewardInput, setRewardInput] = useState("");
  const [addingQSetLinkId, setAddingQSetLinkId] = useState<string | null>(null);
  const [qSetTitle, setQSetTitle] = useState("");
  const [qSetDifficulty, setQSetDifficulty] = useState("0");

  if (!isModuleComposerEnabled()) {
    return (
      <View style={styles.state}>
        <TrainingStateCard
          title="Module Composer disabled"
          message="Enable EXPO_PUBLIC_ENABLE_MODULE_COMPOSER to compose modules from library submodules."
        />
      </View>
    );
  }

  if (browsingLibrary) {
    return (
      <LibraryBrowserScreen
        selectMode
        onClose={() => setBrowsingLibrary(false)}
        onSelectTemplate={(template) => {
          setBrowsingLibrary(false);
          void composer.addLibraryTemplate(template.id);
        }}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="arrow-back" size={20} color="#174EA6" />
          <Text style={styles.backText}>Back to drafts</Text>
        </Pressable>

        <Text style={styles.title}>Module Draft Canvas</Text>
        <Text style={styles.subtitle}>Compose submodules from the library, adjust rewards, and preview before publishing.</Text>

        {composer.error ? <Text style={styles.error}>{composer.error}</Text> : null}

        {composer.loading ? (
          <TrainingStateCard title="Loading draft composition…" loading />
        ) : composer.links.length === 0 ? (
          <TrainingStateCard
            title="No submodules linked yet"
            message="Add a reusable submodule from the library to begin composing this module."
          />
        ) : (
          composer.links.map((link, index) => {
            const mergedQSets = mergeLinkQSets(link);
            const effectiveReward = link.rewardOverride ?? link.library?.defaultRewardPool ?? 0;

            return (
              <View key={link.id} style={styles.linkCard}>
                <View style={styles.linkHeader}>
                  <View style={styles.linkTitleWrap}>
                    <Text style={styles.linkTitle}>
                      {index + 1}. {localize(link.library?.name, "en") || link.library?.slug || link.libraryId}
                    </Text>
                    <Text style={styles.linkMeta}>
                      {link.library?.exerciseType ?? "submodule"} · Effective reward: {effectiveReward} coins
                      {link.rewardOverride !== null ? " (override)" : " (default)"}
                    </Text>
                  </View>

                  <View style={styles.orderControls}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Move submodule up"
                      disabled={index === 0 || composer.saving}
                      onPress={() => void composer.reorder(index, index - 1)}
                      style={[styles.iconBtn, index === 0 && styles.disabled]}
                    >
                      <Ionicons name="chevron-up" size={18} color="#174EA6" />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Move submodule down"
                      disabled={index === composer.links.length - 1 || composer.saving}
                      onPress={() => void composer.reorder(index, index + 1)}
                      style={[styles.iconBtn, index === composer.links.length - 1 && styles.disabled]}
                    >
                      <Ionicons name="chevron-down" size={18} color="#174EA6" />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.qSetList}>
                  {mergedQSets.map((set) => (
                    <Text key={set.id} style={styles.qSetItem}>
                      • {localize(set.title, "en") || `Set ${set.position + 1}`} ({set.source}, diff {set.difficultyIndex})
                    </Text>
                  ))}
                </View>

                {editingRewardLinkId === link.id ? (
                  <View style={styles.inlineForm}>
                    <TextInput
                      value={rewardInput}
                      onChangeText={setRewardInput}
                      keyboardType="numeric"
                      placeholder="Leave blank to inherit default"
                      style={styles.input}
                    />
                    <Pressable
                      onPress={() => {
                        const trimmed = rewardInput.trim();
                        const parsed = trimmed === "" ? null : Number(trimmed);
                        setEditingRewardLinkId(null);
                        if (parsed === null || (!Number.isNaN(parsed) && parsed >= 0)) {
                          void composer.setRewardOverride(link.id, parsed);
                        }
                      }}
                      style={styles.smallPrimary}
                    >
                      <Text style={styles.smallPrimaryText}>Save reward</Text>
                    </Pressable>
                  </View>
                ) : null}

                {addingQSetLinkId === link.id ? (
                  <View style={styles.inlineForm}>
                    <TextInput value={qSetTitle} onChangeText={setQSetTitle} placeholder="Draft QSet title" style={styles.input} />
                    <TextInput value={qSetDifficulty} onChangeText={setQSetDifficulty} keyboardType="numeric" placeholder="Difficulty index" style={styles.input} />
                    <Pressable
                      onPress={() => {
                        if (!qSetTitle.trim()) return;
                        const titleText = qSetTitle.trim();
                        setAddingQSetLinkId(null);
                        setQSetTitle("");
                        void composer.addDraftQSet(link.id, {
                          title: { en: titleText, ms: titleText },
                          difficultyIndex: Number(qSetDifficulty) || 0,
                          rewardCoins: 0,
                          questions: [],
                        });
                      }}
                      style={styles.smallPrimary}
                    >
                      <Text style={styles.smallPrimaryText}>Save draft QSet</Text>
                    </Pressable>
                  </View>
                ) : null}

                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => {
                      setEditingRewardLinkId(editingRewardLinkId === link.id ? null : link.id);
                      setRewardInput(link.rewardOverride === null ? "" : String(link.rewardOverride));
                    }}
                    style={styles.actionBtn}
                  >
                    <Text style={styles.actionText}>Reward</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setAddingQSetLinkId(addingQSetLinkId === link.id ? null : link.id)}
                    style={styles.actionBtn}
                  >
                    <Text style={styles.actionText}>Add qset</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void composer.remove(link.id)}
                    style={[styles.actionBtn, styles.removeBtn]}
                  >
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}

        <Pressable accessibilityRole="button" onPress={() => setBrowsingLibrary(true)} style={styles.secondaryButton}>
          <Ionicons name="add" size={20} color="#174EA6" />
          <Text style={styles.secondaryButtonText}>Add submodule</Text>
        </Pressable>

        {composer.links.length > 0 && moduleId && versionId ? (
          <View style={styles.footerRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push(
                  `/submodules/${composer.links[0]!.id}?source=preview&moduleId=${encodeURIComponent(moduleId)}&versionId=${encodeURIComponent(versionId)}`,
                )
              }
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Preview</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/composer/${moduleId}/${versionId}/review`)}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Review & Publish</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  state: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#F8FAFC" },
  page: { flexGrow: 1, padding: 20, backgroundColor: "#F8FAFC" },
  content: { width: "100%", maxWidth: 680, alignSelf: "center", gap: 14 },
  backRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { color: "#174EA6", fontSize: 15, fontWeight: "700" },
  title: { color: "#172B4D", fontSize: 25, fontWeight: "800" },
  subtitle: { color: "#64748B", fontSize: 15, lineHeight: 22 },
  error: { color: "#B42318", fontSize: 14, fontWeight: "700" },
  linkCard: { padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#DCE6F1", backgroundColor: "#FFFFFF", gap: 10 },
  linkHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  linkTitleWrap: { flex: 1, gap: 4 },
  linkTitle: { color: "#172B4D", fontSize: 17, fontWeight: "800" },
  linkMeta: { color: "#64748B", fontSize: 13 },
  orderControls: { flexDirection: "row", gap: 6 },
  iconBtn: { padding: 6, borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1" },
  disabled: { opacity: 0.35 },
  qSetList: { gap: 4 },
  qSetItem: { color: "#475569", fontSize: 14 },
  inlineForm: { gap: 8, paddingTop: 6 },
  input: { borderWidth: 1.5, borderColor: "#CBD5E1", borderRadius: 10, padding: 10, backgroundColor: "#F8FAFC", fontSize: 14 },
  smallPrimary: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: "#174EA6" },
  smallPrimaryText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  actionRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#F8FAFC" },
  actionText: { color: "#174EA6", fontSize: 13, fontWeight: "700" },
  removeBtn: { borderColor: "#FECACA", backgroundColor: "#FEF2F2" },
  removeText: { color: "#B42318", fontSize: 13, fontWeight: "700" },
  footerRow: { gap: 10 },
  secondaryButton: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, borderWidth: 1.5, borderColor: "#174EA6", backgroundColor: "#FFFFFF" },
  secondaryButtonText: { color: "#174EA6", fontSize: 16, fontWeight: "800" },
  primaryButton: { minHeight: 52, borderRadius: 12, backgroundColor: "#174EA6", alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
});
