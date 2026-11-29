import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../auth/AuthProvider";
import { Text } from "../../../shared/ui/native";
import TrainingStateCard from "../components/TrainingStateCard";
import { localize } from "../trainingApi";
import {
  createSubmoduleLibraryTemplate,
  listSubmoduleLibrary,
  type ComposerExerciseType,
  type SubmoduleLibrarySummary,
} from "./composerApi";

const EXERCISE_FILTERS: Array<{ key: "all" | ComposerExerciseType; label: string }> = [
  { key: "all", label: "All" },
  { key: "try_to_guess", label: "Challenge" },
  { key: "tell_me_more", label: "Story Telling" },
  { key: "find_the_pair", label: "Find the Pair" },
];

type LibraryBrowserScreenProps = {
  selectMode?: boolean;
  onSelectTemplate?: (template: SubmoduleLibrarySummary) => void;
  onClose?: () => void;
};

export default function LibraryBrowserScreen({
  selectMode = false,
  onSelectTemplate,
  onClose,
}: LibraryBrowserScreenProps) {
  const { apiRequest } = useAuth();
  const [items, setItems] = useState<SubmoduleLibrarySummary[]>([]);
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | ComposerExerciseType>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<ComposerExerciseType>("try_to_guess");
  const [newReward, setNewReward] = useState("25");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listSubmoduleLibrary(apiRequest, {
        exerciseType: filterType === "all" ? undefined : filterType,
        q: query || undefined,
      });
      setItems(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load submodule library.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, filterType, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateTemplate = async () => {
    if (!newSlug.trim() || !newName.trim()) return;
    setError(null);
    try {
      const created = await createSubmoduleLibraryTemplate(apiRequest, {
        slug: newSlug.trim(),
        exercise_type: newType,
        name: { en: newName.trim(), ms: newName.trim() },
        instructions: { en: "Complete the activity.", ms: "Lengkapkan aktiviti ini." },
        icon_name: newType === "find_the_pair" ? "puzzle" : newType === "tell_me_more" ? "book-open-variant" : "magnify",
        default_reward_pool: Number(newReward) || 0,
      });
      setCreating(false);
      setNewSlug("");
      setNewName("");
      await load();
      if (selectMode && onSelectTemplate) {
        onSelectTemplate(created);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create library template.");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.content}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Submodule Library</Text>
          {onClose ? (
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color="#174EA6" />
            </Pressable>
          ) : null}
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search reusable submodules…"
          style={styles.searchInput}
        />

        <View style={styles.filterRow}>
          {EXERCISE_FILTERS.map((item) => (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => setFilterType(item.key)}
              style={[styles.filterPill, filterType === item.key && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, filterType === item.key && styles.filterTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => setCreating((value) => !value)}
          style={styles.secondaryButton}
        >
          <Ionicons name="add-circle-outline" size={20} color="#174EA6" />
          <Text style={styles.secondaryButtonText}>
            {creating ? "Cancel new template" : "Create new template"}
          </Text>
        </Pressable>

        {creating ? (
          <View style={styles.createCard}>
            <Text style={styles.cardHeading}>New Reusable Submodule</Text>
            <TextInput value={newSlug} onChangeText={setNewSlug} placeholder="Slug (e.g. animal-pairs)" style={styles.input} />
            <TextInput value={newName} onChangeText={setNewName} placeholder="Display name" style={styles.input} />
            <TextInput value={newReward} onChangeText={setNewReward} keyboardType="numeric" placeholder="Default reward coins" style={styles.input} />
            <View style={styles.filterRow}>
              {(["try_to_guess", "tell_me_more", "find_the_pair"] as const).map((type) => (
                <Pressable
                  key={type}
                  onPress={() => setNewType(type)}
                  style={[styles.filterPill, newType === type && styles.filterPillActive]}
                >
                  <Text style={[styles.filterText, newType === type && styles.filterTextActive]}>
                    {type}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable accessibilityRole="button" onPress={() => void handleCreateTemplate()} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Save template</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <TrainingStateCard title="Loading submodule library…" loading />
        ) : error ? (
          <TrainingStateCard title="Library unavailable" message={error} actionLabel="Retry" onAction={() => void load()} />
        ) : items.length === 0 ? (
          <Text style={styles.empty}>No matching reusable submodules found.</Text>
        ) : (
          items.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle}>{localize(item.name, "en") || item.slug}</Text>
                <Text style={styles.cardMeta}>
                  {item.exerciseType} · {item.qsetCount} QSets · {item.defaultRewardPool} coins · Used in {item.usedByModuleCount} drafts
                </Text>
              </View>
              {selectMode && onSelectTemplate ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onSelectTemplate(item)}
                  style={styles.selectButton}
                >
                  <Text style={styles.selectButtonText}>Add</Text>
                </Pressable>
              ) : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, backgroundColor: "#F8FAFC" },
  content: { width: "100%", maxWidth: 680, alignSelf: "center", gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: "#172B4D", fontSize: 24, fontWeight: "800" },
  closeBtn: { padding: 8 },
  searchInput: { borderWidth: 1.5, borderColor: "#CBD5E1", borderRadius: 12, padding: 12, backgroundColor: "#FFFFFF", fontSize: 16 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filterPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF" },
  filterPillActive: { borderColor: "#174EA6", backgroundColor: "#EAF2FF" },
  filterText: { color: "#475569", fontSize: 13, fontWeight: "700" },
  filterTextActive: { color: "#174EA6" },
  secondaryButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 12, borderWidth: 1.5, borderColor: "#174EA6", backgroundColor: "#FFFFFF" },
  secondaryButtonText: { color: "#174EA6", fontSize: 15, fontWeight: "800" },
  createCard: { padding: 16, borderRadius: 16, borderWidth: 1.5, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", gap: 10 },
  cardHeading: { color: "#172B4D", fontSize: 16, fontWeight: "800" },
  input: { borderWidth: 1.5, borderColor: "#CBD5E1", borderRadius: 10, padding: 10, backgroundColor: "#F8FAFC", fontSize: 15 },
  primaryButton: { minHeight: 48, borderRadius: 12, backgroundColor: "#174EA6", alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  card: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: "#DCE6F1", backgroundColor: "#FFFFFF" },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: "#172B4D", fontSize: 17, fontWeight: "800" },
  cardMeta: { color: "#64748B", fontSize: 13 },
  selectButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: "#174EA6" },
  selectButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  empty: { color: "#64748B", fontSize: 15 },
});
