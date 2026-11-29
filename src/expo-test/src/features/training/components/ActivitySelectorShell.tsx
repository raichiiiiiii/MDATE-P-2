import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Text } from "../../../shared/ui/native";
import type { Language } from "../trainingApi";
import TrainingHeader from "./TrainingHeader";
import TrainingStateCard from "./TrainingStateCard";

export type ActivitySelectorShellProps = {
  language: Language;
  onToggleLanguage: () => void;
  onBack: () => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  moduleTitle: string;
  hasActivities: boolean;
  activityTitle: string;
  activityPosition: string;
  canMove: boolean;
  onMove: (direction: -1 | 1) => void;
  iconName: string;
  children: ReactNode;
};

export default function ActivitySelectorShell({
  language,
  onToggleLanguage,
  onBack,
  loading,
  error,
  onRetry,
  moduleTitle,
  hasActivities,
  activityTitle,
  activityPosition,
  canMove,
  onMove,
  iconName,
  children,
}: ActivitySelectorShellProps) {
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.content}>
        <TrainingHeader
          eyebrow="CHOOSE AN ACTIVITY"
          language={language}
          onToggleLanguage={onToggleLanguage}
          onBack={onBack}
          backLabel="Return to modules"
        />

        {loading ? (
          <TrainingStateCard title="Loading activities…" loading />
        ) : error ? (
          <TrainingStateCard
            title="Activities couldn't be loaded"
            message={error}
            actionLabel="Try again"
            onAction={onRetry}
          />
        ) : !hasActivities ? (
          <TrainingStateCard
            title="No activities available"
            message="Exercise types will appear here when they are published for this module."
          />
        ) : (
          <>
            <Text style={styles.moduleContext}>{moduleTitle}</Text>
            <View style={styles.hero}>
              <View style={styles.activityCircle}>
                <MaterialCommunityIcons
                  name={(iconName || "puzzle") as never}
                  size={59}
                  color="#174EA6"
                />
              </View>
              <Text style={styles.supportingText}>
                {language === "ms"
                  ? "Pilih aktiviti untuk melihat set latihan."
                  : "Choose an activity to view its practice sets."}
              </Text>
            </View>

            <View style={styles.carousel}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous activity"
                disabled={!canMove}
                onPress={() => onMove(-1)}
                style={[styles.arrowButton, !canMove && styles.disabled]}
              >
                <Ionicons name="chevron-back" size={27} color="#174EA6" />
              </Pressable>
              <View style={styles.titleBlock}>
                <Text accessibilityRole="header" style={styles.activityTitle}>
                  {activityTitle}
                </Text>
                <Text style={styles.position}>{activityPosition}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next activity"
                disabled={!canMove}
                onPress={() => onMove(1)}
                style={[styles.arrowButton, !canMove && styles.disabled]}
              >
                <Ionicons name="chevron-forward" size={27} color="#174EA6" />
              </Pressable>
            </View>

            {children}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    padding: 20,
    paddingTop: 20,
    paddingBottom: 36,
    backgroundColor: "#F8FAFC",
  },
  content: { width: "100%", maxWidth: 520, alignSelf: "center", gap: 16 },
  moduleContext: {
    color: "#64748B",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    marginTop: -5,
  },
  hero: { alignItems: "center", gap: 13, paddingTop: 1 },
  activityCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 1.5,
    borderColor: "#2D3748",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  supportingText: { color: "#64748B", fontSize: 16, lineHeight: 23, textAlign: "center" },
  carousel: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  arrowButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: "#B8C7D9",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.35 },
  titleBlock: { flex: 1, alignItems: "center", gap: 5 },
  activityTitle: {
    color: "#172B4D",
    fontSize: 24,
    lineHeight: 31,
    fontWeight: "800",
    textAlign: "center",
  },
  position: { color: "#64748B", fontSize: 16, fontWeight: "600" },
});
