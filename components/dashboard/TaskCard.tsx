import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type TaskCardTask = {
  id: number;
  title: string;
  completed?: boolean;
  selected?: boolean;
  time?: string | null;
  scheduleLabel?: string | null;
  category?: string;
  windowStatus?: "anytime" | "in_window" | "locked_early" | "locked_late";
  windowBadgeText?: string | null;
};

type TaskCardProps = {
  task: TaskCardTask;
  onToggle: (id: number) => void;
  onSchedulePress?: () => void;
};

function getBadgeStyle(
  category?: string,
  windowStatus?: TaskCardTask["windowStatus"]
) {
  if (windowStatus === "in_window") {
    return {
      container: styles.windowOpenBadge,
      text: styles.windowOpenText,
      iconColor: "#047857",
      iconName: "checkmark-circle-outline" as const,
    };
  }
  if (windowStatus === "locked_early") {
    return {
      container: styles.windowLockedEarlyBadge,
      text: styles.windowLockedEarlyText,
      iconColor: "#b45309",
      iconName: "lock-closed-outline" as const,
    };
  }
  if (windowStatus === "locked_late") {
    return {
      container: styles.windowLockedLateBadge,
      text: styles.windowLockedLateText,
      iconColor: "#b91c1c",
      iconName: "lock-closed-outline" as const,
    };
  }
  if (category === "Periodic") {
    return {
      container: styles.periodicBadge,
      text: styles.periodicBadgeText,
      iconColor: "#6d28d9",
      iconName: "calendar-outline" as const,
    };
  }
  if (category === "Unplanned_As_Required") {
    return {
      container: styles.unplannedBadge,
      text: styles.unplannedBadgeText,
      iconColor: "#0f766e",
      iconName: "alarm-outline" as const,
    };
  }
  return {
    container: styles.dailyBadge,
    text: styles.dailyBadgeText,
    iconColor: "#1d4ed8",
    iconName: "time-outline" as const,
  };
}

export default function TaskCard({
  task,
  onToggle,
  onSchedulePress,
}: TaskCardProps) {
  const badgeTheme = getBadgeStyle(task.category, task.windowStatus);
  const displayBadgeText = task.windowBadgeText || task.scheduleLabel;
  const hasBadge = Boolean(displayBadgeText);
  const isLocked =
    !task.completed &&
    (task.windowStatus === "locked_early" ||
      task.windowStatus === "locked_late");

  return (
    <TouchableOpacity
      style={[
        styles.card,
        task.completed && styles.completedCard,
        isLocked && styles.lockedCard,
      ]}
      onPress={() => onToggle(task.id)}
      activeOpacity={0.8}
    >
      {/* Checkbox */}
      <View
        style={[
          styles.checkbox,
          task.selected && styles.checked,
          isLocked && styles.lockedCheckbox,
        ]}
      />

      {/* Text + Schedule / Window Badge */}
      <View style={styles.content}>
        <Text style={[styles.text, task.completed && styles.doneText]}>
          {task.title}
        </Text>

        {hasBadge && (
          <View style={styles.badgeRow}>
            <TouchableOpacity
              disabled={!onSchedulePress}
              activeOpacity={0.75}
              onPress={onSchedulePress}
              style={[styles.scheduleBadge, badgeTheme.container]}
            >
              <Ionicons
                name={badgeTheme.iconName}
                size={13}
                color={badgeTheme.iconColor}
              />
              <Text style={[styles.scheduleBadgeText, badgeTheme.text]}>
                {displayBadgeText}
              </Text>
              {onSchedulePress && (
                <Ionicons
                  name="create-outline"
                  size={12}
                  color={badgeTheme.iconColor}
                  style={{ marginLeft: 2 }}
                />
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {!hasBadge && onSchedulePress && !task.completed && (
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onSchedulePress}
          style={styles.addScheduleBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="time-outline" size={15} color="#2563eb" />
          <Text style={styles.addScheduleText}>Time</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
    elevation: 2,
  },
  completedCard: {
    opacity: 0.5,
  },
  lockedCard: {
    backgroundColor: "#fafafa",
  },
  checkbox: {
    height: 22,
    width: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#ef4444",
    marginRight: 12,
  },
  checked: {
    backgroundColor: "#ef4444",
  },
  lockedCheckbox: {
    borderColor: "#cbd5e1",
  },
  content: {
    flex: 1,
  },
  text: {
    fontSize: 16,
    color: "#111827",
  },
  doneText: {
    textDecorationLine: "line-through",
    color: "#888",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 7,
  },
  scheduleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  dailyBadge: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
  },
  periodicBadge: {
    backgroundColor: "#f5f3ff",
    borderColor: "#ddd6fe",
  },
  unplannedBadge: {
    backgroundColor: "#f0fdfa",
    borderColor: "#99f6e4",
  },
  windowOpenBadge: {
    backgroundColor: "#ecfdf5",
    borderColor: "#a7f3d0",
  },
  windowLockedEarlyBadge: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
  },
  windowLockedLateBadge: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
  },
  scheduleBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    flexShrink: 1,
  },
  dailyBadgeText: {
    color: "#1d4ed8",
  },
  periodicBadgeText: {
    color: "#6d28d9",
  },
  unplannedBadgeText: {
    color: "#0f766e",
  },
  windowOpenText: {
    color: "#047857",
  },
  windowLockedEarlyText: {
    color: "#b45309",
  },
  windowLockedLateText: {
    color: "#b91c1c",
  },
  addScheduleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    marginLeft: 8,
  },
  addScheduleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563eb",
  },
});
