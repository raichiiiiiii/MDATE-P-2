import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "../../../shared/ui/native";
import { recordUnknownActivityType } from "../core/activityTelemetry";

type UnsupportedActivityProps = {
  type: string;
};

/**
 * Soft fallback rendered when the backend returns an activity type that is not
 * registered in the current client build. Never throws or blocks siblings.
 */
export default function UnsupportedActivity({ type }: UnsupportedActivityProps) {
  useEffect(() => {
    recordUnknownActivityType(type);
  }, [type]);

  return (
    <View style={styles.card} accessibilityRole="alert">
      <View style={styles.header}>
        <Ionicons name="alert-circle-outline" size={22} color="#9A3412" />
        <Text style={styles.title}>Unsupported activity</Text>
      </View>
      <Text style={styles.message}>
        This activity isn't supported in your current version.
      </Text>
      <Text style={styles.detail}>Activity type: {type || "unknown"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#FDBA74",
    backgroundColor: "#FFF7ED",
    padding: 16,
    gap: 6,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: "#9A3412", fontSize: 16, fontWeight: "800" },
  message: { color: "#7C2D12", fontSize: 15, lineHeight: 22 },
  detail: { color: "#9A3412", fontSize: 13, fontWeight: "600" },
});
