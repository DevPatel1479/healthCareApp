import { useEffect, useState } from "react";
import DateTimePicker, {
    DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import {
    TaskCategory,
    formatDateYYYYMMDD,
    formatScheduleDateShort,
    formatTime12h,
    formatTimeHHMM,
    parseDateYYYYMMDDToDate,
    parseTimeHHMMToDate,
} from "@/utils/localTaskSchedule";

type TaskSchedulePickerProps = {
    category: TaskCategory;
    selectedDate: string | null;
    selectedTime: string | null;
    onChangeDate: (date: string | null) => void;
    onChangeTime: (time: string | null) => void;
};

type PickerMode = "date" | "time" | null;

const DAILY_TIME_PRESETS = [
    { label: "Morning", sublabel: "8:00 AM", value: "08:00", icon: "sunny-outline" as const },
    { label: "Noon", sublabel: "12:30 PM", value: "12:30", icon: "partly-sunny-outline" as const },
    { label: "Evening", sublabel: "6:00 PM", value: "18:00", icon: "moon-outline" as const },
    { label: "Night", sublabel: "9:00 PM", value: "21:00", icon: "bed-outline" as const },
];

function getRelativeDate(offsetDays: number): string {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return formatDateYYYYMMDD(d);
}

const PERIODIC_DATE_PRESETS = [
    { label: "Today", offsetDays: 0 },
    { label: "Tomorrow", offsetDays: 1 },
    { label: "+3 Days", offsetDays: 3 },
    { label: "Next Week", offsetDays: 7 },
];

export default function TaskSchedulePicker({
    category,
    selectedDate,
    selectedTime,
    onChangeDate,
    onChangeTime,
}: TaskSchedulePickerProps) {
    const [pickerMode, setPickerMode] = useState<PickerMode>(null);
    const [unplannedScheduled, setUnplannedScheduled] = useState<boolean>(
        Boolean(selectedDate || selectedTime)
    );

    useEffect(() => {
        setPickerMode(null);
        if (category === "Unplanned_As_Required") {
            setUnplannedScheduled(Boolean(selectedDate || selectedTime));
        }
    }, [category, selectedDate, selectedTime]);

    const triggerHaptic = () => {
        Haptics.selectionAsync().catch(() => {});
    };

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const openPicker = (mode: "date" | "time") => {
        if (category === "Daily_Routine" && mode === "date") {
            return;
        }
        triggerHaptic();
        setPickerMode(mode);
    };

    const handlePickerChange = (
        event: DateTimePickerEvent,
        picked?: Date
    ) => {
        const activeMode = pickerMode;

        if (Platform.OS === "android") {
            setPickerMode(null);
        }

        if (event.type === "dismissed" || !picked || !activeMode) {
            return;
        }

        if (activeMode === "date") {
            onChangeDate(formatDateYYYYMMDD(picked));
        } else if (activeMode === "time") {
            onChangeTime(formatTimeHHMM(picked));
        }
    };

    const getPickerValue = (): Date => {
        if (pickerMode === "date") {
            return parseDateYYYYMMDDToDate(selectedDate);
        }
        return parseTimeHHMMToDate(selectedTime);
    };

    const renderNativePicker = () => {
        if (!pickerMode) return null;

        if (Platform.OS === "ios") {
            return (
                <View style={styles.iosPickerContainer}>
                    <View style={styles.iosPickerHeader}>
                        <Text style={styles.iosPickerTitle}>
                            {pickerMode === "date" ? "Select Date" : "Select Time"}
                        </Text>
                        <TouchableOpacity
                            onPress={() => setPickerMode(null)}
                            style={styles.iosDoneBtn}
                        >
                            <Text style={styles.iosDoneText}>Done</Text>
                        </TouchableOpacity>
                    </View>
                    <DateTimePicker
                        value={getPickerValue()}
                        mode={pickerMode}
                        display="spinner"
                        minimumDate={pickerMode === "date" ? todayStart : undefined}
                        onChange={handlePickerChange}
                    />
                </View>
            );
        }

        return (
            <DateTimePicker
                value={getPickerValue()}
                mode={pickerMode}
                display="default"
                minimumDate={pickerMode === "date" ? todayStart : undefined}
                onChange={handlePickerChange}
            />
        );
    };

    // ---------------------------------------------------
    // 1. DAILY ROUTINE -> TIME ONLY (NEVER ASK FOR DATE)
    // ---------------------------------------------------
    if (category === "Daily_Routine") {
        return (
            <View style={[styles.card, styles.dailyCard]}>
                <View style={styles.cardHeader}>
                    <View style={styles.titleRow}>
                        <View style={[styles.iconWrap, styles.dailyIconWrap]}>
                            <Ionicons name="time" size={18} color="#2563eb" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardTitle}>Daily Reminder Time</Text>
                            <Text style={styles.cardSubtitle}>
                                Repeats every day at this time (no date needed)
                            </Text>
                        </View>
                    </View>
                    <View style={[styles.badge, styles.dailyBadge]}>
                        <Text style={[styles.badgeText, styles.dailyBadgeText]}>
                            Daily
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => openPicker("time")}
                    style={[
                        styles.mainTimeTile,
                        selectedTime && styles.mainTimeTileActive,
                    ]}
                >
                    <View style={styles.mainTimeLeft}>
                        <Ionicons
                            name="alarm-outline"
                            size={22}
                            color={selectedTime ? "#1d4ed8" : "#64748b"}
                        />
                        <View style={{ marginLeft: 10 }}>
                            <Text style={styles.tileMiniLabel}>DAILY TIME</Text>
                            <Text
                                style={[
                                    styles.mainTimeValue,
                                    !selectedTime && styles.placeholderValue,
                                ]}
                            >
                                {selectedTime
                                    ? formatTime12h(selectedTime)
                                    : "Tap to pick a time (optional)"}
                            </Text>
                        </View>
                    </View>

                    {selectedTime ? (
                        <TouchableOpacity
                            onPress={() => {
                                triggerHaptic();
                                onChangeTime(null);
                            }}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={styles.clearIconBtn}
                        >
                            <Ionicons
                                name="close-circle"
                                size={22}
                                color="#64748b"
                            />
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.pickPill}>
                            <Text style={styles.pickPillText}>Pick</Text>
                        </View>
                    )}
                </TouchableOpacity>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                >
                    {DAILY_TIME_PRESETS.map((preset) => {
                        const active = selectedTime === preset.value;
                        return (
                            <TouchableOpacity
                                key={preset.value}
                                activeOpacity={0.8}
                                onPress={() => {
                                    triggerHaptic();
                                    onChangeTime(active ? null : preset.value);
                                }}
                                style={[
                                    styles.presetChip,
                                    active && styles.presetChipDailyActive,
                                ]}
                            >
                                <Ionicons
                                    name={preset.icon}
                                    size={14}
                                    color={active ? "#ffffff" : "#2563eb"}
                                />
                                <Text
                                    style={[
                                        styles.presetChipText,
                                        active && styles.presetChipTextActive,
                                    ]}
                                >
                                    {preset.label} · {preset.sublabel}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {renderNativePicker()}
            </View>
        );
    }

    // ---------------------------------------------------
    // 2. PERIODIC -> DATE + TIME PICKER
    // ---------------------------------------------------
    if (category === "Periodic") {
        const hasAny = Boolean(selectedDate || selectedTime);

        return (
            <View style={[styles.card, styles.periodicCard]}>
                <View style={styles.cardHeader}>
                    <View style={styles.titleRow}>
                        <View style={[styles.iconWrap, styles.periodicIconWrap]}>
                            <Ionicons name="calendar" size={18} color="#7c3aed" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.cardTitle}>
                                Periodic Date & Time
                            </Text>
                            <Text style={styles.cardSubtitle}>
                                Choose when this periodic task is scheduled
                            </Text>
                        </View>
                    </View>
                    <View style={[styles.badge, styles.periodicBadge]}>
                        <Text style={[styles.badgeText, styles.periodicBadgeText]}>
                            Periodic
                        </Text>
                    </View>
                </View>

                <View style={styles.twoColRow}>
                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => openPicker("date")}
                        style={[
                            styles.splitTile,
                            selectedDate && styles.splitTilePeriodicActive,
                        ]}
                    >
                        <View style={styles.splitTileTop}>
                            <Ionicons
                                name="calendar-outline"
                                size={16}
                                color={selectedDate ? "#6d28d9" : "#64748b"}
                            />
                            <Text style={styles.tileMiniLabel}>DATE</Text>
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.splitTileValue,
                                !selectedDate && styles.placeholderValue,
                            ]}
                        >
                            {selectedDate
                                ? formatScheduleDateShort(selectedDate)
                                : "Select date"}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => openPicker("time")}
                        style={[
                            styles.splitTile,
                            selectedTime && styles.splitTilePeriodicActive,
                        ]}
                    >
                        <View style={styles.splitTileTop}>
                            <Ionicons
                                name="time-outline"
                                size={16}
                                color={selectedTime ? "#6d28d9" : "#64748b"}
                            />
                            <Text style={styles.tileMiniLabel}>TIME</Text>
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.splitTileValue,
                                !selectedTime && styles.placeholderValue,
                            ]}
                        >
                            {selectedTime
                                ? formatTime12h(selectedTime)
                                : "Select time"}
                        </Text>
                    </TouchableOpacity>
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}
                >
                    {PERIODIC_DATE_PRESETS.map((preset) => {
                        const presetDate = getRelativeDate(preset.offsetDays);
                        const active = selectedDate === presetDate;
                        return (
                            <TouchableOpacity
                                key={preset.label}
                                activeOpacity={0.8}
                                onPress={() => {
                                    triggerHaptic();
                                    onChangeDate(active ? null : presetDate);
                                }}
                                style={[
                                    styles.presetChip,
                                    styles.presetChipPeriodic,
                                    active && styles.presetChipPeriodicActive,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.presetChipText,
                                        styles.presetChipPeriodicText,
                                        active && styles.presetChipTextActive,
                                    ]}
                                >
                                    {preset.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {hasAny && (
                    <TouchableOpacity
                        onPress={() => {
                            triggerHaptic();
                            onChangeDate(null);
                            onChangeTime(null);
                        }}
                        style={styles.clearLinkRow}
                    >
                        <Ionicons
                            name="trash-outline"
                            size={14}
                            color="#6b7280"
                        />
                        <Text style={styles.clearLinkText}>Clear date & time</Text>
                    </TouchableOpacity>
                )}

                {renderNativePicker()}
            </View>
        );
    }

    // ---------------------------------------------------
    // 3. UNPLANNED / AS REQUIRED -> OPTIONAL FLEXIBLE TOGGLE
    // ---------------------------------------------------
    const handleToggleUnplannedMode = (enableSchedule: boolean) => {
        triggerHaptic();
        setUnplannedScheduled(enableSchedule);
        if (!enableSchedule) {
            setPickerMode(null);
            onChangeDate(null);
            onChangeTime(null);
        } else if (!selectedDate && !selectedTime) {
            onChangeDate(getRelativeDate(0));
        }
    };

    return (
        <View style={[styles.card, styles.unplannedCard]}>
            <View style={styles.cardHeader}>
                <View style={styles.titleRow}>
                    <View style={[styles.iconWrap, styles.unplannedIconWrap]}>
                        <Ionicons name="flash" size={18} color="#0f766e" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Optional Timing</Text>
                        <Text style={styles.cardSubtitle}>
                            Do anytime as needed, or set a target date & time
                        </Text>
                    </View>
                </View>
                <View style={[styles.badge, styles.unplannedBadge]}>
                    <Text style={[styles.badgeText, styles.unplannedBadgeText]}>
                        Flexible
                    </Text>
                </View>
            </View>

            <View style={styles.segmentedRow}>
                <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => handleToggleUnplannedMode(false)}
                    style={[
                        styles.segmentBtn,
                        !unplannedScheduled && styles.segmentBtnUnplannedActive,
                    ]}
                >
                    <Ionicons
                        name="infinite-outline"
                        size={16}
                        color={!unplannedScheduled ? "#ffffff" : "#475569"}
                    />
                    <Text
                        style={[
                            styles.segmentText,
                            !unplannedScheduled && styles.segmentTextActive,
                        ]}
                    >
                        Anytime
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => handleToggleUnplannedMode(true)}
                    style={[
                        styles.segmentBtn,
                        unplannedScheduled && styles.segmentBtnUnplannedActive,
                    ]}
                >
                    <Ionicons
                        name="calendar-outline"
                        size={16}
                        color={unplannedScheduled ? "#ffffff" : "#475569"}
                    />
                    <Text
                        style={[
                            styles.segmentText,
                            unplannedScheduled && styles.segmentTextActive,
                        ]}
                    >
                        Set Date & Time
                    </Text>
                </TouchableOpacity>
            </View>

            {unplannedScheduled && (
                <View style={[styles.twoColRow, { marginTop: 12 }]}>
                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => openPicker("date")}
                        style={[
                            styles.splitTile,
                            selectedDate && styles.splitTileUnplannedActive,
                        ]}
                    >
                        <View style={styles.splitTileTop}>
                            <Ionicons
                                name="calendar-outline"
                                size={16}
                                color={selectedDate ? "#0f766e" : "#64748b"}
                            />
                            <Text style={styles.tileMiniLabel}>DATE</Text>
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.splitTileValue,
                                !selectedDate && styles.placeholderValue,
                            ]}
                        >
                            {selectedDate
                                ? formatScheduleDateShort(selectedDate)
                                : "Any date"}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => openPicker("time")}
                        style={[
                            styles.splitTile,
                            selectedTime && styles.splitTileUnplannedActive,
                        ]}
                    >
                        <View style={styles.splitTileTop}>
                            <Ionicons
                                name="time-outline"
                                size={16}
                                color={selectedTime ? "#0f766e" : "#64748b"}
                            />
                            <Text style={styles.tileMiniLabel}>TIME</Text>
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.splitTileValue,
                                !selectedTime && styles.placeholderValue,
                            ]}
                        >
                            {selectedTime
                                ? formatTime12h(selectedTime)
                                : "Pick time"}
                        </Text>
                    </TouchableOpacity>
                </View>
            )}

            {renderNativePicker()}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginTop: 14,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1.5,
    },
    dailyCard: {
        backgroundColor: "#f8faff",
        borderColor: "#dbeafe",
    },
    periodicCard: {
        backgroundColor: "#faf8ff",
        borderColor: "#e9d5ff",
    },
    unplannedCard: {
        backgroundColor: "#f4fbfa",
        borderColor: "#ccfbf1",
    },
    cardHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        marginBottom: 12,
        gap: 8,
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
        gap: 10,
    },
    iconWrap: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    dailyIconWrap: {
        backgroundColor: "#dbeafe",
    },
    periodicIconWrap: {
        backgroundColor: "#ede9fe",
    },
    unplannedIconWrap: {
        backgroundColor: "#ccfbf1",
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: "700",
        color: "#0f172a",
    },
    cardSubtitle: {
        fontSize: 12,
        color: "#64748b",
        marginTop: 2,
    },
    badge: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
    },
    dailyBadge: {
        backgroundColor: "#dbeafe",
    },
    periodicBadge: {
        backgroundColor: "#ede9fe",
    },
    unplannedBadge: {
        backgroundColor: "#ccfbf1",
    },
    badgeText: {
        fontSize: 11,
        fontWeight: "700",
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
    mainTimeTile: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#ffffff",
        borderWidth: 1.5,
        borderColor: "#e2e8f0",
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    mainTimeTileActive: {
        borderColor: "#2563eb",
        backgroundColor: "#eff6ff",
    },
    mainTimeLeft: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
    },
    tileMiniLabel: {
        fontSize: 10,
        fontWeight: "700",
        color: "#64748b",
        letterSpacing: 0.6,
    },
    mainTimeValue: {
        fontSize: 16,
        fontWeight: "700",
        color: "#0f172a",
        marginTop: 2,
    },
    placeholderValue: {
        fontSize: 14,
        fontWeight: "500",
        color: "#94a3b8",
    },
    pickPill: {
        backgroundColor: "#2563eb",
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
    },
    pickPillText: {
        color: "#ffffff",
        fontSize: 12,
        fontWeight: "700",
    },
    clearIconBtn: {
        padding: 2,
    },
    chipsRow: {
        marginTop: 10,
        gap: 8,
        paddingRight: 4,
    },
    presetChip: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: "#ffffff",
        borderWidth: 1,
        borderColor: "#bfdbfe",
        paddingHorizontal: 11,
        paddingVertical: 7,
        borderRadius: 999,
    },
    presetChipDailyActive: {
        backgroundColor: "#2563eb",
        borderColor: "#2563eb",
    },
    presetChipPeriodic: {
        borderColor: "#ddd6fe",
    },
    presetChipPeriodicActive: {
        backgroundColor: "#7c3aed",
        borderColor: "#7c3aed",
    },
    presetChipText: {
        fontSize: 12,
        fontWeight: "600",
        color: "#1d4ed8",
    },
    presetChipPeriodicText: {
        color: "#6d28d9",
    },
    presetChipTextActive: {
        color: "#ffffff",
    },
    twoColRow: {
        flexDirection: "row",
        gap: 10,
    },
    splitTile: {
        flex: 1,
        backgroundColor: "#ffffff",
        borderWidth: 1.5,
        borderColor: "#e2e8f0",
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    splitTilePeriodicActive: {
        borderColor: "#7c3aed",
        backgroundColor: "#f5f3ff",
    },
    splitTileUnplannedActive: {
        borderColor: "#0f766e",
        backgroundColor: "#f0fdfa",
    },
    splitTileTop: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        marginBottom: 4,
    },
    splitTileValue: {
        fontSize: 14,
        fontWeight: "700",
        color: "#0f172a",
    },
    clearLinkRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 4,
        marginTop: 10,
    },
    clearLinkText: {
        fontSize: 12,
        fontWeight: "600",
        color: "#6b7280",
    },
    segmentedRow: {
        flexDirection: "row",
        backgroundColor: "#e2e8f0",
        borderRadius: 12,
        padding: 3,
        gap: 4,
    },
    segmentBtn: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 9,
        borderRadius: 10,
    },
    segmentBtnUnplannedActive: {
        backgroundColor: "#0f766e",
    },
    segmentText: {
        fontSize: 13,
        fontWeight: "600",
        color: "#475569",
    },
    segmentTextActive: {
        color: "#ffffff",
    },
    iosPickerContainer: {
        marginTop: 12,
        backgroundColor: "#ffffff",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "#e2e8f0",
        overflow: "hidden",
    },
    iosPickerHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: "#f1f5f9",
        backgroundColor: "#f8fafc",
    },
    iosPickerTitle: {
        fontSize: 13,
        fontWeight: "700",
        color: "#334155",
    },
    iosDoneBtn: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        backgroundColor: "#2563eb",
    },
    iosDoneText: {
        color: "#ffffff",
        fontSize: 13,
        fontWeight: "700",
    },
});
