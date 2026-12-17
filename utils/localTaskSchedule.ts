import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";

export type TaskCategory =
    | "Daily_Routine"
    | "Unplanned_As_Required"
    | "Periodic";

export type LocalTaskSchedule = {
    category: TaskCategory;
    /** YYYY-MM-DD (always null for Daily_Routine) */
    date: string | null;
    /** HH:mm 24-hour format (e.g. "08:30") */
    time: string | null;
    updatedAt: string;
    /** Set true when user explicitly cleared schedule on this device */
    cleared?: boolean;
};

type PendingScheduleEntry = LocalTaskSchedule & {
    signature: string;
    createdAtMs: number;
};

type StoredScheduleMap = {
    byTaskId: Record<string, LocalTaskSchedule>;
    byAssignmentId: Record<string, LocalTaskSchedule>;
    pending: PendingScheduleEntry[];
};

export type TaskLike = {
    assignment_id: number;
    task_id?: number;
    task: {
        task_id: number;
        description: string;
        task_category: string;
        scheduled_time: string | null;
    };
};

export type TaskWindowEvaluation = {
    canComplete: boolean;
    status: "anytime" | "in_window" | "locked_early" | "locked_late";
    badgeText: string | null;
    windowText: string | null;
    reason?: string;
};

export const COMPLETION_WINDOW_MINUTES = 30;

const EMPTY_STORE: StoredScheduleMap = {
    byTaskId: {},
    byAssignmentId: {},
    pending: [],
};

const STORAGE_KEY_PREFIX = "patient_local_task_schedules_";
const SCHEDULE_TAG_REGEX = /\s*\[\[\s*sch:([^\]]+)\]\]/gi;
const SCHEDULE_TAG_SINGLE_REGEX = /\[\[\s*sch:([^\]]+)\]\]/i;

function getStorageKey(patientId: string | number): string {
    return `${STORAGE_KEY_PREFIX}${String(patientId)}`;
}

function getFileStorePath(patientId: string | number): string | null {
    if (!FileSystem.documentDirectory) return null;
    return `${FileSystem.documentDirectory}task_schedules_${String(patientId)}.json`;
}

export function normalizeCategory(category: string): TaskCategory {
    if (
        category === "Daily_Routine" ||
        category === "Unplanned_As_Required" ||
        category === "Periodic"
    ) {
        return category;
    }
    return "Daily_Routine";
}

export function stripScheduleTag(description?: string | null): string {
    if (!description) return "";
    return description.replace(SCHEDULE_TAG_REGEX, "").trim();
}

export function makeTaskSignature(category: string, description: string): string {
    return `${category}::${stripScheduleTag(description).toLowerCase()}`;
}

export function encodeTaskDescriptionWithSchedule(
    description: string,
    schedule: LocalTaskSchedule | null
): string {
    const clean = stripScheduleTag(description);
    if (!schedule || schedule.cleared || (!schedule.date && !schedule.time)) {
        return clean;
    }

    if (schedule.category === "Daily_Routine" && schedule.time) {
        return `${clean} [[sch:D|${schedule.time}]]`;
    }

    const code = schedule.category === "Periodic" ? "P" : "U";
    const datePart = schedule.date || "";
    const timePart = schedule.time || "";
    return `${clean} [[sch:${code}|${datePart}|${timePart}]]`;
}

export function parseScheduleFromDescription(
    description?: string | null
): { cleanDescription: string; schedule: LocalTaskSchedule | null } {
    const raw = description || "";
    const cleanDescription = stripScheduleTag(raw);
    const match = raw.match(SCHEDULE_TAG_SINGLE_REGEX);

    if (!match || !match[1]) {
        return { cleanDescription, schedule: null };
    }

    const parts = match[1].split("|").map((p) => p.trim());
    const typeCode = (parts[0] || "").toUpperCase();

    if (typeCode === "D") {
        const time = parts[1] && /^\d{2}:\d{2}$/.test(parts[1]) ? parts[1] : null;
        if (!time) {
            return { cleanDescription, schedule: null };
        }
        return {
            cleanDescription,
            schedule: {
                category: "Daily_Routine",
                date: null,
                time,
                updatedAt: "",
            },
        };
    }

    if (typeCode === "P" || typeCode === "U") {
        const category: TaskCategory =
            typeCode === "P" ? "Periodic" : "Unplanned_As_Required";
        const date =
            parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) ? parts[1] : null;
        const time =
            parts[2] && /^\d{2}:\d{2}$/.test(parts[2]) ? parts[2] : null;
        if (!date && !time) {
            return { cleanDescription, schedule: null };
        }
        return {
            cleanDescription,
            schedule: {
                category,
                date,
                time,
                updatedAt: "",
            },
        };
    }

    return { cleanDescription, schedule: null };
}

export function formatDateYYYYMMDD(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function formatTimeHHMM(date: Date): string {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
}

export function parseTimeHHMMToDate(timeHHMM?: string | null, baseDate?: Date): Date {
    const date = baseDate ? new Date(baseDate) : new Date();
    if (!timeHHMM || !/^\d{2}:\d{2}$/.test(timeHHMM)) {
        date.setSeconds(0, 0);
        return date;
    }
    const [h, m] = timeHHMM.split(":").map(Number);
    date.setHours(h, m, 0, 0);
    return date;
}

export function parseDateYYYYMMDDToDate(dateStr?: string | null): Date {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        return now;
    }
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d);
}

export function formatTime12h(timeHHMM: string): string {
    if (!/^\d{2}:\d{2}$/.test(timeHHMM)) return timeHHMM;
    const [hour24, minute] = timeHHMM.split(":").map(Number);
    const suffix = hour24 >= 12 ? "PM" : "AM";
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function formatDateObjTime12h(date: Date): string {
    return formatTime12h(formatTimeHHMM(date));
}

export function formatScheduleDateShort(dateStr: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;

    const todayStr = formatDateYYYYMMDD(new Date());
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = formatDateYYYYMMDD(tomorrow);

    if (dateStr === todayStr) return "Today";
    if (dateStr === tomorrowStr) return "Tomorrow";

    const date = parseDateYYYYMMDDToDate(dateStr);
    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year:
            date.getFullYear() !== new Date().getFullYear()
                ? "numeric"
                : undefined,
    });
}

export function sanitizeScheduleForCategory(
    category: TaskCategory,
    date: string | null,
    time: string | null
): LocalTaskSchedule | null {
    // Daily tasks never store a date — only time.
    const cleanDate = category === "Daily_Routine" ? null : date || null;
    const cleanTime = time || null;

    if (!cleanDate && !cleanTime) {
        return null;
    }

    return {
        category,
        date: cleanDate,
        time: cleanTime,
        updatedAt: new Date().toISOString(),
    };
}

export function formatLocalScheduleLabel(
    schedule: LocalTaskSchedule | null | undefined,
    backendScheduledTime?: string | null
): string | null {
    if (schedule && !schedule.cleared) {
        const timePart = schedule.time ? formatTime12h(schedule.time) : null;
        if (schedule.category === "Daily_Routine") {
            return timePart ? `Daily · ${timePart}` : null;
        }
        const datePart = schedule.date
            ? formatScheduleDateShort(schedule.date)
            : null;
        if (datePart && timePart) {
            return `${datePart} · ${timePart}`;
        }
        if (datePart) {
            return datePart;
        }
        if (timePart) {
            return timePart;
        }
        return null;
    }

    if (backendScheduledTime) {
        const parsed = new Date(backendScheduledTime);
        if (!Number.isNaN(parsed.getTime())) {
            return parsed.toLocaleTimeString("en-IN", {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
            });
        }
    }

    return null;
}

export function evaluateTaskCompletionWindow(
    schedule: LocalTaskSchedule | null | undefined,
    now: Date = new Date(),
    windowMinutes: number = COMPLETION_WINDOW_MINUTES
): TaskWindowEvaluation {
    if (!schedule || schedule.cleared || (!schedule.date && !schedule.time)) {
        return {
            canComplete: true,
            status: "anytime",
            badgeText: null,
            windowText: null,
        };
    }

    const windowMs = windowMinutes * 60 * 1000;

    // Date-only schedule (no specific time)
    if (schedule.date && !schedule.time) {
        const todayStr = formatDateYYYYMMDD(now);
        const dateLabel = formatScheduleDateShort(schedule.date);
        if (todayStr === schedule.date) {
            return {
                canComplete: true,
                status: "in_window",
                badgeText: `Open Today (${dateLabel})`,
                windowText: dateLabel,
            };
        }
        const isBefore = todayStr < schedule.date;
        return {
            canComplete: false,
            status: isBefore ? "locked_early" : "locked_late",
            badgeText: isBefore
                ? `Locked · Scheduled for ${dateLabel}`
                : `Window Closed · Was ${dateLabel}`,
            windowText: dateLabel,
            reason: isBefore
                ? `This task is scheduled for ${dateLabel} and cannot be completed early.`
                : `The scheduled date (${dateLabel}) has passed.`,
        };
    }

    // Time-based window (Daily, or Periodic/Unplanned with time)
    const baseDate =
        schedule.category !== "Daily_Routine" && schedule.date
            ? parseDateYYYYMMDDToDate(schedule.date)
            : new Date(now);
    const target = parseTimeHHMMToDate(schedule.time, baseDate);
    const windowStart = new Date(target.getTime() - windowMs);
    const windowEnd = new Date(target.getTime() + windowMs);

    const startLabel = formatDateObjTime12h(windowStart);
    const endLabel = formatDateObjTime12h(windowEnd);
    const timeRange = `${startLabel} – ${endLabel}`;
    const datePrefix =
        schedule.category !== "Daily_Routine" && schedule.date
            ? `${formatScheduleDateShort(schedule.date)} · `
            : schedule.category === "Daily_Routine"
              ? "Daily · "
              : "";
    const fullWindowText = `${datePrefix}${timeRange}`;

    if (now >= windowStart && now <= windowEnd) {
        return {
            canComplete: true,
            status: "in_window",
            badgeText: `Open Now · ${timeRange}`,
            windowText: fullWindowText,
        };
    }

    if (now < windowStart) {
        return {
            canComplete: false,
            status: "locked_early",
            badgeText: `Locked · ${fullWindowText}`,
            windowText: fullWindowText,
            reason: `This task can only be completed during its scheduled window (${fullWindowText}).`,
        };
    }

    return {
        canComplete: false,
        status: "locked_late",
        badgeText: `Window Closed · ${fullWindowText}`,
        windowText: fullWindowText,
        reason: `The scheduled completion window (${fullWindowText}) has passed.`,
    };
}

export function getScheduleSortValue(
    schedule: LocalTaskSchedule | null | undefined,
    backendScheduledTime?: string | null
): number {
    if (schedule && !schedule.cleared) {
        if (schedule.category === "Daily_Routine" && schedule.time) {
            const [h, m] = schedule.time.split(":").map(Number);
            const todayAtTime = new Date();
            todayAtTime.setHours(h, m, 0, 0);
            return todayAtTime.getTime();
        }
        if (schedule.date && schedule.time) {
            return parseTimeHHMMToDate(
                schedule.time,
                parseDateYYYYMMDDToDate(schedule.date)
            ).getTime();
        }
        if (schedule.date) {
            const dateObj = parseDateYYYYMMDDToDate(schedule.date);
            dateObj.setHours(23, 59, 0, 0);
            return dateObj.getTime();
        }
        if (schedule.time) {
            return parseTimeHHMMToDate(schedule.time).getTime();
        }
    }

    if (backendScheduledTime) {
        const parsed = new Date(backendScheduledTime).getTime();
        if (!Number.isNaN(parsed)) {
            return parsed;
        }
    }

    return Number.MAX_SAFE_INTEGER;
}

function normalizeStore(parsed: Partial<StoredScheduleMap> | null): StoredScheduleMap {
    if (!parsed) {
        return { ...EMPTY_STORE, byTaskId: {}, byAssignmentId: {}, pending: [] };
    }
    return {
        byTaskId: parsed.byTaskId || {},
        byAssignmentId: parsed.byAssignmentId || {},
        pending: Array.isArray(parsed.pending) ? parsed.pending : [],
    };
}

async function readStore(patientId: string | number): Promise<StoredScheduleMap> {
    // Primary: FileSystem documentDirectory (survives AsyncStorage.clear() on logout/login switch)
    try {
        const filePath = getFileStorePath(patientId);
        if (filePath) {
            const info = await FileSystem.getInfoAsync(filePath);
            if (info.exists) {
                const rawFile = await FileSystem.readAsStringAsync(filePath);
                if (rawFile) {
                    return normalizeStore(JSON.parse(rawFile));
                }
            }
        }
    } catch (err) {
        console.log("FileSystem schedule read fallback:", err);
    }

    // Secondary: AsyncStorage
    try {
        const raw = await AsyncStorage.getItem(getStorageKey(patientId));
        if (!raw) return normalizeStore(null);
        return normalizeStore(JSON.parse(raw));
    } catch (err) {
        console.log("Failed to read local task schedules:", err);
        return normalizeStore(null);
    }
}

async function writeStore(
    patientId: string | number,
    store: StoredScheduleMap
): Promise<void> {
    const serialized = JSON.stringify(store);

    try {
        const filePath = getFileStorePath(patientId);
        if (filePath) {
            await FileSystem.writeAsStringAsync(filePath, serialized);
        }
    } catch (err) {
        console.log("Failed to write FileSystem task schedules:", err);
    }

    try {
        await AsyncStorage.setItem(getStorageKey(patientId), serialized);
    } catch (err) {
        console.log("Failed to save AsyncStorage task schedules:", err);
    }
}

export async function saveLocalScheduleForTask(
    patientId: string | number,
    params: {
        taskId?: number | null;
        assignmentId?: number | null;
        category: string;
        description: string;
        schedule: LocalTaskSchedule | null;
    }
): Promise<void> {
    const store = await readStore(patientId);
    const { taskId, assignmentId, category, description, schedule } = params;

    const entryToSave: LocalTaskSchedule = schedule ?? {
        category: normalizeCategory(category),
        date: null,
        time: null,
        updatedAt: new Date().toISOString(),
        cleared: true,
    };

    if (taskId != null) {
        store.byTaskId[String(taskId)] = entryToSave;
    }
    if (assignmentId != null) {
        store.byAssignmentId[String(assignmentId)] = entryToSave;
    }

    // If the create API response didn't expose taskId/assignmentId,
    // keep a short-lived pending signature entry to bind right after fetchTasks().
    if (taskId == null && assignmentId == null && schedule) {
        const signature = makeTaskSignature(category, description);
        const filtered = store.pending.filter((p) => p.signature !== signature);
        filtered.push({
            ...entryToSave,
            signature,
            createdAtMs: Date.now(),
        });
        store.pending = filtered.slice(-20);
    }

    await writeStore(patientId, store);
}

export async function resolveSchedulesForTasks(
    patientId: string | number,
    tasks: TaskLike[],
    previousAssignmentIds?: Set<number>
): Promise<Record<number, LocalTaskSchedule>> {
    const store = await readStore(patientId);
    const resolvedByAssignmentId: Record<number, LocalTaskSchedule> = {};
    let storeChanged = false;

    // Drop stale pending entries older than 15 minutes
    const now = Date.now();
    const freshPending = store.pending.filter(
        (entry) => now - entry.createdAtMs < 15 * 60 * 1000
    );
    if (freshPending.length !== store.pending.length) {
        store.pending = freshPending;
        storeChanged = true;
    }

    // Pass 1: Match preserved local storage overrides (Way 2: same device across accounts/restarts)
    for (const item of tasks) {
        const taskId = item.task?.task_id ?? item.task_id;
        const assignmentId = item.assignment_id;
        const byTask = taskId != null ? store.byTaskId[String(taskId)] : undefined;
        const byAssignment = store.byAssignmentId[String(assignmentId)];
        const match = byTask || byAssignment;

        if (match) {
            if (!match.cleared) {
                resolvedByAssignmentId[assignmentId] = match;
            } else {
                // Keep marker in map only if needed internally; caller checks !schedule.cleared
                resolvedByAssignmentId[assignmentId] = match;
            }
            if (taskId != null && !byTask) {
                store.byTaskId[String(taskId)] = match;
                storeChanged = true;
            }
        }
    }

    // Pass 2: Promote pending signature matches from createPatientTask
    if (store.pending.length > 0) {
        const remainingPending: PendingScheduleEntry[] = [];

        for (const pendingEntry of store.pending) {
            const candidates = tasks.filter(
                (t) =>
                    !resolvedByAssignmentId[t.assignment_id] &&
                    makeTaskSignature(t.task.task_category, t.task.description) ===
                        pendingEntry.signature
            );

            const preferred =
                candidates.find(
                    (c) =>
                        previousAssignmentIds &&
                        !previousAssignmentIds.has(c.assignment_id)
                ) ||
                [...candidates].sort(
                    (a, b) => b.assignment_id - a.assignment_id
                )[0];

            if (preferred) {
                const { signature: _sig, createdAtMs: _ts, ...schedule } =
                    pendingEntry;
                const taskId = preferred.task?.task_id ?? preferred.task_id;
                resolvedByAssignmentId[preferred.assignment_id] = schedule;
                if (taskId != null) {
                    store.byTaskId[String(taskId)] = schedule;
                }
                store.byAssignmentId[String(preferred.assignment_id)] = schedule;
                storeChanged = true;
            } else {
                remainingPending.push(pendingEntry);
            }
        }

        if (remainingPending.length !== store.pending.length) {
            store.pending = remainingPending;
            storeChanged = true;
        }
    }

    // Pass 3 (Fallback / Way 1): Parse embedded [[sch:...]] tag from task.description
    // Works across two separate phones & WebSocket events with zero backend changes!
    for (const item of tasks) {
        if (resolvedByAssignmentId[item.assignment_id]) {
            continue;
        }
        const { schedule: tagSchedule } = parseScheduleFromDescription(
            item.task?.description
        );
        if (tagSchedule) {
            resolvedByAssignmentId[item.assignment_id] = tagSchedule;
        }
    }

    if (storeChanged) {
        await writeStore(patientId, store);
    }

    // Filter out cleared markers from returned active schedules
    const activeOnly: Record<number, LocalTaskSchedule> = {};
    for (const [idStr, sched] of Object.entries(resolvedByAssignmentId)) {
        if (!sched.cleared) {
            activeOnly[Number(idStr)] = sched;
        }
    }

    return activeOnly;
}

export function resolveSingleTaskScheduleSync(
    localMap: Record<number, LocalTaskSchedule>,
    item: TaskLike
): LocalTaskSchedule | null {
    const local = localMap[item.assignment_id];
    if (local) {
        return local.cleared ? null : local;
    }
    const { schedule } = parseScheduleFromDescription(item.task?.description);
    return schedule;
}
