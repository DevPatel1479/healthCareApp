import { useEffect, useRef, useState } from "react";
import DateTimePicker, {
    DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

import SpeechToTaskButton from "@/components/dashboard/SpeechToTaskButton";
import TaskSchedulePicker from "@/components/dashboard/TaskSchedulePicker";
import {
    LocalTaskSchedule,
    TaskCategory,
    encodeTaskDescriptionWithSchedule,
    formatLocalScheduleLabel,
    getScheduleSortValue,
    normalizeCategory,
    resolveSchedulesForTasks,
    resolveSingleTaskScheduleSync,
    sanitizeScheduleForCategory,
    saveLocalScheduleForTask,
    stripScheduleTag,
} from "@/utils/localTaskSchedule";




import {
    ActivityIndicator,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
    Image,
    Linking,
    FlatList,
    Platform
} from "react-native";

import StatsHeader from "@/components/dashboard/StatsHeader";
import TaskCard from "@/components/dashboard/TaskCard";
import { ENDPOINTS } from "@/api/endpoints";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { connectPatientSocket, disconnectSocket } from "@/services/socket";
import { styles } from "../../styles/patient.styles";
import { apiClient } from "@/api/apiClient";
import { tokenStorage } from "@/api/tokenStorage";



type TaskAssignment = {
    assignment_id: number;
    task_id: number;

    status:
    | "completed"
    | "pending"
    | "skipped"
    | "refused";

    time_done?: string | null;

    flag_level?: "green" | "yellow" | "red";

    observation?: string | null;

    photo_evidence?: string | null;

    task: {
        task_id: number;
        description: string;
        task_category: string;
        scheduled_time: string | null;
    };

    patient?: {
        name: string;
    } | null;

    caregiver?: {
        name: string;
        phone: string;
    } | null;
};


type GroupedTasks = Record<string, TaskAssignment[]>;

export default function PatientDashboard() {
    const router = useRouter();
    const { date: routeDate } =
        useLocalSearchParams<{
            date?: string;
        }>();
    const { width, height } = useWindowDimensions();
    const [refreshing, setRefreshing] = useState(false);

    const getTodayString = () => {
        const today = new Date();

        const year = today.getFullYear();

        const month = String(
            today.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            today.getDate()
        ).padStart(2, "0");

        return `${year}-${month}-${day}`;
    };


    const formatDateForDisplay = (
        dateString: string
    ) => {
        const [year, month, day] =
            dateString.split("-").map(Number);

        const date = new Date(
            year,
            month - 1,
            day
        );

        return date.toLocaleDateString(
            "en-IN",
            {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
            }
        );
    };


    const todayString = getTodayString();

    const selectedDate =
        typeof routeDate === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(routeDate)
            ? routeDate
            : todayString;


    const isCurrentDate =
        selectedDate === todayString;


    const isHistoricalDate =
        !isCurrentDate;


    const [datePickerVisible, setDatePickerVisible] =
        useState(false);


    const getDateObject = (
        dateString: string
    ) => {
        const [year, month, day] =
            dateString.split("-").map(Number);

        return new Date(
            year,
            month - 1,
            day
        );
    };

    const [creating, setCreating] = useState(false);
    const [tasks, setTasks] = useState<TaskAssignment[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [observationModal, setObservationModal] = useState(false);
    const [selectedObservation, setSelectedObservation] = useState<string | null>(null);
    // CREATE TASK MODAL
    const [modalVisible, setModalVisible] = useState(false);
    const [taskInput, setTaskInput] = useState("");
    const [taskScheduleDate, setTaskScheduleDate] = useState<string | null>(null);
    const [taskScheduleTime, setTaskScheduleTime] = useState<string | null>(null);
    const [localSchedules, setLocalSchedules] = useState<Record<number, LocalTaskSchedule>>({});
    const localSchedulesRef = useRef<Record<number, LocalTaskSchedule>>({});
    const [editingScheduleTask, setEditingScheduleTask] = useState<TaskAssignment | null>(null);
    const [editScheduleDate, setEditScheduleDate] = useState<string | null>(null);
    const [editScheduleTime, setEditScheduleTime] = useState<string | null>(null);
    const [savingEditSchedule, setSavingEditSchedule] = useState(false);

    const [caregiverModal, setCaregiverModal] = useState(false);
    const [patientName, setPatientName] = useState("Client");
    const [selectedCategory, setSelectedCategory] = useState<TaskCategory>(
        "Daily_Routine"
    );
    const [caregiver, setCaregiver] = useState<{
        caregiver_id: number | null;
        name: string;
        phone: string;
        shift?: string;
    } | null>(null);
    const categoryOptions: {
        label: string;
        subtitle: string;
        icon: keyof typeof Ionicons.glyphMap;
        value: TaskCategory;
    }[] = [
        {
            label: "Daily / Routine Task",
            subtitle: "Set daily reminder time",
            icon: "repeat-outline",
            value: "Daily_Routine",
        },
        {
            label: "Unplanned / As and When Required",
            subtitle: "Anytime or optional date & time",
            icon: "flash-outline",
            value: "Unplanned_As_Required",
        },
        {
            label: "Periodic",
            subtitle: "Schedule specific date & time",
            icon: "calendar-outline",
            value: "Periodic",
        },
    ];
    const [imageModal, setImageModal] = useState(false);
    const [qrModalVisible, setQrModalVisible] = useState(false);
    const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
    const [loadingQr, setLoadingQr] = useState(false);
    const [contactsVisible, setContactsVisible] = useState(false);
    const [contactsLoading, setContactsLoading] = useState(false);
    const [contactsError, setContactsError] = useState("");
    const [contacts, setContacts] = useState<any[]>([]);
    const [selectedImageUrl, setSelectedImageUrl] =
        useState<string | null>(null);

    const [imageModalLoading, setImageModalLoading] = useState(false);
    const [imageModalError, setImageModalError] = useState("");

    const isSelectedDateToday = () => {
        const today = new Date();

        const todayString =
            `${today.getFullYear()}-${String(
                today.getMonth() + 1
            ).padStart(2, "0")}-${String(
                today.getDate()
            ).padStart(2, "0")}`;

        return selectedDate === todayString;
    };
    useEffect(() => {
        if (isSelectedDateToday()) {
            console.log("refreshing caregiver ... ");
            refreshCaregiver().catch(() => {});
        }
    }, [selectedDate]);


    useEffect(() => {
        const loadPatientName = async () => {
            try {
                const fullName = await AsyncStorage.getItem("full_name");

                if (fullName) {
                    setPatientName(fullName);
                }
            } catch (err) {
                console.log("Failed to load patient name", err);
            }
        };

        loadPatientName();
    }, []);

    useEffect(() => {

        if (isHistoricalDate) {
            setModalVisible(false);
            setEditingScheduleTask(null);
        }

    }, [isHistoricalDate]);

    useEffect(() => {
        let socket: any;
        let cancelled = false;
        const initializeSocket = async () => {


            // ----------------------------------------
            // HISTORICAL DATE
            // ----------------------------------------
            // Absolutely no socket connection.
            // ----------------------------------------
            if (!isCurrentDate) {
                console.log(
                    "Historical date selected:",
                    selectedDate,
                    "Socket disabled"
                );

                disconnectSocket();

                return;
            }

            // ----------------------------------------
            // CURRENT DATE
            // ----------------------------------------
            const referenceId = await AsyncStorage.getItem("reference_id");
            if (!referenceId || cancelled) {
                console.log("Patient reference_id not found");
                return;
            }
            console.log(
                "Current date selected:",
                selectedDate,
                "Socket enabled"
            );


            socket = connectPatientSocket(Number(referenceId)); // 🔥 patient id

            socket.on("task_updated", (updatedTask: any) => {

                console.log("🔥 Patient received update:", updatedTask);

                setTasks((prev) => {

                    const updated = prev.map((task) =>
                        task.assignment_id === updatedTask.assignment_id
                            ? {
                                ...task,
                                status: updatedTask.status,
                                observation: updatedTask.observation,
                                time_done: updatedTask.time_done,
                                flag_level: updatedTask.flag_level,
                                photo_evidence: updatedTask.photo_evidence,
                                task: {
                                    ...task.task,
                                    ...updatedTask.task,
                                },
                            }
                            : task
                    );

                    // ✅ Re-sort after realtime update
                    return [...updated].sort((a, b) => {

                        // CATEGORY ORDER
                        const categoryPriority: Record<string, number> = {
                            Daily_Routine: 0,
                            Unplanned_As_Required: 1,
                            Periodic: 2,
                        };

                        const categoryCompare =
                            categoryPriority[a.task.task_category] -
                            categoryPriority[b.task.task_category];

                        if (categoryCompare !== 0) {
                            return categoryCompare;
                        }

                        // PENDING FIRST
                        const statusPriority: Record<string, number> = {
                            pending: 0,
                            completed: 1,
                            skipped: 1,
                            refused: 1,
                        };

                        const statusCompare =
                            statusPriority[a.status] -
                            statusPriority[b.status];

                        if (statusCompare !== 0) {
                            return statusCompare;
                        }

                        // OPTIONAL TIME SORT
                        const timeA = getScheduleSortValue(
                            resolveSingleTaskScheduleSync(
                                localSchedulesRef.current,
                                a
                            ),
                            a.task.scheduled_time
                        );

                        const timeB = getScheduleSortValue(
                            resolveSingleTaskScheduleSync(
                                localSchedulesRef.current,
                                b
                            ),
                            b.task.scheduled_time
                        );

                        return timeA - timeB;
                    });
                });
            });
            socket.on("daily_tasks_regenerated", async (data: any) => {

                console.log(
                    "🔄 Patient daily tasks regenerated:",
                    data
                );

                // fetch latest regenerated tasks
                await fetchTasks(false);

                Alert.alert(
                    "Tasks Updated",
                    "New daily tasks are available."
                );
            });
        };
        initializeSocket();

        return () => {
            cancelled = true;


            if (socket) {
                socket.off("task_updated");
                socket.off("daily_tasks_regenerated");
            }
            // VERY IMPORTANT:
            // When changing:
            // today -> yesterday
            // disconnect old socket.

            disconnectSocket();
        };
    }, [
        selectedDate,
        isCurrentDate,
    ]);

    const handleShowQr = async () => {
        try {
            setLoadingQr(true);

            const patientId =
                await AsyncStorage.getItem("reference_id");

            const res = await apiClient.get(
                ENDPOINTS.getPatientQrCode(
                    String(patientId)
                )
            );

            const json = await res.data;


            if (!json.success) {
                throw new Error(
                    json.message || "Failed to load QR"
                );
            }
            console.log(`qr code url : ${json.qr_code_url}`);
            setQrCodeUrl(json.qr_code_url);
            setQrModalVisible(true);

        } catch (err: any) {

            Alert.alert(
                "Error",
                err.message || "Failed to fetch QR code"
            );

        } finally {

            setLoadingQr(false);

        }
    };

    const handleLogout = () => {
        Alert.alert(
            "Logout",
            "Are you sure you want to logout?",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Logout",
                    style: "destructive",
                    onPress: async () => {
                        disconnectSocket();


                        await tokenStorage.remove();


                        await AsyncStorage.clear();

                        router.replace("/(auth)/login");
                    },
                },
            ]
        );
    };


    const handleOpenFeedback = () => {
        router.push({
            pathname: "/(patient)/feedback",
            params: {
                selectedDate,
                caregiverId:
                    caregiver?.caregiver_id != null
                        ? String(caregiver.caregiver_id)
                        : "",
            },
        });
    };
    const refreshCaregiver = async () => {
        try {

            const res = await apiClient.get(
                ENDPOINTS.refreshCaregiver()
            );

            const json = res.data;

            if (!json.success) {
                throw new Error(
                    json.message || "Failed to refresh caregiver"
                );
            }



            const updatedCaregiver = json.data?.caregiver;

            console.log(updatedCaregiver);

            if (updatedCaregiver) {
                console.log("Assigned caregiver API data:", updatedCaregiver);
                const id =
                    updatedCaregiver.caregiver_id ??
                    updatedCaregiver.id;
                setCaregiver({
                    caregiver_id: id != null ? Number(id) : null,
                    name: updatedCaregiver.name,
                    phone: updatedCaregiver.phone_number,
                });
            } else {
                setCaregiver(null);
            }


        } catch (err: any) {
            const status = err?.response?.status;
            const data = err?.response?.data;

            // No assigned caregiver is an expected state.
            if (
                status === 404 &&
                data?.message === "No caregiver is currently assigned"
            ) {
                setCaregiver(null);
                console.log("No caregiver currently assigned.");
                return;
            }

            console.log(
                "Refresh caregiver request failed:",
                status,
                data || err.message
            );

            console.log(
                "Refresh caregiver failed:",
                data || err.message
            );

            throw err;
        }

    };


    // ---------------- FETCH TASKS ----------------
    const fetchTasks = async (
        showLoader = true,
        previousAssignmentIds?: Set<number>
    ) => {
        try {
            if (showLoader) {
                setLoading(true);
            }
            // } else {
            //     setRefreshing(true);
            // }

            setError("");
            const referenceId = await AsyncStorage.getItem("reference_id");

            const res = await apiClient.get(ENDPOINTS.getPatientTasks(String(referenceId)),
                {
                    params: {
                        date: selectedDate,
                    },
                }
            );
            const json = await res.data;

            if (!json.success) {
                throw new Error(json.message || "Failed to fetch tasks");
            }
            console.log(json);
            const fetchedTasks: TaskAssignment[] = json.data || [];
            if (referenceId) {
                const resolvedSchedules = await resolveSchedulesForTasks(
                    referenceId,
                    fetchedTasks,
                    previousAssignmentIds
                );
                localSchedulesRef.current = resolvedSchedules;
                setLocalSchedules(resolvedSchedules);
            }
            setTasks(fetchedTasks);
            // Only if your task API actually returns caregiver
            if (json.caregiver) {
                setCaregiver(json.caregiver);
            }
            // setCaregiver(json.caregiver || null);
        } catch (err: any) {
            if (err?.response?.status === 401) {
                return;
            }
            const message = err.message || "Something went wrong";

            if (showLoader) {
                setError(message);
            } else {
                Alert.alert("Refresh Failed", message);
            }
        } finally {
            setLoading(false);
            // setRefreshing(false);
        }
    };

    const handleRefresh = async () => {
        setRefreshing(true);

        try {
            if (isSelectedDateToday()) {

                // Current date:
                // refresh both tasks and current caregiver
                await Promise.all([
                    fetchTasks(false),
                    refreshCaregiver(),
                ]);
            } else {
                console.log("not calling refresh caregiver");
                // Historical date:
                // ONLY fetch historical tasks.
                // Do NOT call refreshCaregiver because it is
                // current-date based.
                await fetchTasks(false);
            }
        } catch (err: any) {
            console.log(
                "Refresh error:",
                err?.response?.data || err.message
            );

            Alert.alert(
                "Refresh Failed",
                err?.response?.data?.message ||
                err.message ||
                "Unable to refresh dashboard"
            );
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchTasks(true);
    }, [selectedDate]);

    // ---------------- GROUP ----------------

    const categoryOrder = [
        "Daily_Routine",
        "Unplanned_As_Required",
        "Periodic",
    ];

    // ---------------- TASK STATUS SORT ----------------
    // Pending first, completed/skipped/refused last
    const statusPriority: Record<string, number> = {
        pending: 0,
        completed: 1,
        skipped: 1,
        refused: 1,
    };

    // ---------------- GROUP + SORT ----------------
    const grouped: GroupedTasks = {};

    // create empty categories in correct order
    categoryOrder.forEach((category) => {
        grouped[category] = [];
    });

    // group tasks
    tasks.forEach((task) => {
        const category = task.task.task_category;

        if (!grouped[category]) {
            grouped[category] = [];
        }

        grouped[category].push(task);
    });

    // sort tasks inside every category
    Object.keys(grouped).forEach((category) => {
        grouped[category].sort((a, b) => {

            // ✅ pending tasks first
            const statusCompare =
                statusPriority[a.status] - statusPriority[b.status];

            if (statusCompare !== 0) {
                return statusCompare;
            }

            // ✅ optional secondary sorting by scheduled time (local or backend)
            const timeA = getScheduleSortValue(
                resolveSingleTaskScheduleSync(localSchedules, a),
                a.task.scheduled_time
            );

            const timeB = getScheduleSortValue(
                resolveSingleTaskScheduleSync(localSchedules, b),
                b.task.scheduled_time
            );

            return timeA - timeB;
        });
    });

    const handleSelectCategory = (nextCategory: TaskCategory) => {
        setSelectedCategory(nextCategory);
        if (nextCategory === "Daily_Routine") {
            setTaskScheduleDate(null);
        }
    };

    const closeCreateTaskModal = () => {
        Keyboard.dismiss();
        setModalVisible(false);
        setTaskScheduleDate(null);
        setTaskScheduleTime(null);
    };

    const openEditScheduleModal = (task: TaskAssignment) => {
        const existing = resolveSingleTaskScheduleSync(localSchedules, task);
        const normalizedCategory = normalizeCategory(task.task.task_category);
        setEditingScheduleTask(task);
        setEditScheduleDate(
            normalizedCategory === "Daily_Routine" ? null : existing?.date ?? null
        );
        setEditScheduleTime(existing?.time ?? null);
    };

    const handleSaveEditedSchedule = async () => {
        if (!editingScheduleTask) return;
        try {
            setSavingEditSchedule(true);
            const referenceId = await AsyncStorage.getItem("reference_id");
            if (!referenceId) return;

            const normalizedCategory = normalizeCategory(
                editingScheduleTask.task.task_category
            );
            const updatedSchedule = sanitizeScheduleForCategory(
                normalizedCategory,
                editScheduleDate,
                editScheduleTime
            );

            await saveLocalScheduleForTask(referenceId, {
                taskId:
                    editingScheduleTask.task?.task_id ??
                    editingScheduleTask.task_id ??
                    null,
                assignmentId: editingScheduleTask.assignment_id,
                category: editingScheduleTask.task.task_category,
                description: editingScheduleTask.task.description,
                schedule: updatedSchedule,
            });

            const nextMap = { ...localSchedulesRef.current };
            if (updatedSchedule) {
                nextMap[editingScheduleTask.assignment_id] = updatedSchedule;
            } else {
                delete nextMap[editingScheduleTask.assignment_id];
            }
            localSchedulesRef.current = nextMap;
            setLocalSchedules(nextMap);
            setEditingScheduleTask(null);
        } catch (err) {
            console.log("Failed to update local schedule:", err);
            Alert.alert("Error", "Could not save schedule time locally.");
        } finally {
            setSavingEditSchedule(false);
        }
    };

    // ---------------- CREATE TASK ----------------
    const handleCreateTask = async () => {
        if (isHistoricalDate) {
            Alert.alert(
                "Historical Date",
                "Tasks cannot be created for a previous date."
            );

            return;
        }
        if (!taskInput.trim()) {

            Alert.alert(
                "Validation",
                "Please enter task description"
            );

            return;
        }

        try {

            setCreating(true);
            const previousAssignmentIds = new Set(
                tasks.map((t) => t.assignment_id)
            );
            const referenceId = await AsyncStorage.getItem("reference_id");
            const localSchedule = sanitizeScheduleForCategory(
                selectedCategory,
                taskScheduleDate,
                taskScheduleTime
            );
            const descriptionPayload = encodeTaskDescriptionWithSchedule(
                taskInput,
                localSchedule
            );
            const res = await apiClient.post(
                ENDPOINTS.createPatientTask(),
                {
                    patient_id: Number(referenceId),
                    description: descriptionPayload,

                    scheduled_time: null,

                    // ✅ send enum exactly as backend expects
                    task_category: selectedCategory,

                }
            );

            const json = await res.data;

            if (!json.success) {

                throw new Error(
                    json.message || "Failed to create task"
                );
            }

            if (localSchedule && referenceId) {
                const createdTaskId =
                    json?.data?.task_id ??
                    json?.data?.task?.task_id ??
                    json?.task_id ??
                    null;
                const createdAssignmentId =
                    json?.data?.assignment_id ??
                    json?.assignment_id ??
                    null;

                await saveLocalScheduleForTask(referenceId, {
                    taskId: createdTaskId != null ? Number(createdTaskId) : null,
                    assignmentId:
                        createdAssignmentId != null
                            ? Number(createdAssignmentId)
                            : null,
                    category: selectedCategory,
                    description: stripScheduleTag(taskInput),
                    schedule: localSchedule,
                });
            }

            // refresh and bind local schedule to created task
            await fetchTasks(false, previousAssignmentIds);

            // reset
            setModalVisible(false);

            setTaskInput("");

            setSelectedCategory("Daily_Routine");
            setTaskScheduleDate(null);
            setTaskScheduleTime(null);

            Alert.alert(
                "Success",
                localSchedule
                    ? "Task created and scheduled locally."
                    : "Task created successfully"
            );

        } catch (err: any) {
            console.log("STATUS:", err?.response?.status);
            console.log("DATA:", err?.response?.data);
            console.log("MESSAGE:", err?.message);
            Alert.alert(
                "Error",
                err?.response?.data?.message || "Something went wrong"
            );

        } finally {

            setCreating(false);
        }
    };

    const handleDateChange = (
        event: DateTimePickerEvent,
        date?: Date
    ) => {
        if (Platform.OS === "android") {
            setDatePickerVisible(false);
        }

        if (
            event.type === "dismissed" ||
            !date
        ) {
            return;
        }

        const today = getDateObject(todayString);

        today.setHours(0, 0, 0, 0);

        date.setHours(0, 0, 0, 0);

        // Don't allow future dates
        if (date > today) {
            Alert.alert(
                "Invalid Date",
                "You can only select today or a previous date."
            );

            return;
        }

        const year = date.getFullYear();

        const month = String(
            date.getMonth() + 1
        ).padStart(2, "0");

        const day = String(
            date.getDate()
        ).padStart(2, "0");

        const newDate =
            `${year}-${month}-${day}`;

        setDatePickerVisible(false);

        router.replace({
            pathname:
                "/(patient)/dashboard",
            params: {
                date: newDate,
            },
        });
    };


    // ---------------- SOS ----------------
    const handleSOS = async () => {
        try {
            setContactsLoading(true);
            setContactsError("");
            const referenceId = await AsyncStorage.getItem("reference_id");
            const patientId = referenceId!;

            const response = await apiClient.get(
                ENDPOINTS.getFamilyLeadContacts(patientId)
            );

            const data = await response.data;

            if (!data.success) {
                throw new Error(
                    data.message ||
                    "Unable to fetch emergency contacts"
                );
            }

            setContacts(data.data || []);
            setContactsVisible(true);

        } catch (error: any) {
            console.log("SOS contacts error:", error);

            setContacts([]);
            setContactsError(
                error?.message ||
                "Failed to load emergency contacts"
            );

            setContactsVisible(true);
        } finally {
            setContactsLoading(false);
        }
    };

    const formatCategory = (cat: string) =>
        cat
            .replaceAll("_", " ")
            .toLowerCase()
            .replace(/\b\w/g, (l) => l.toUpperCase());

    // ---------------- LOADING ----------------
    if (loading) {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator size="large" />
                <Text>Loading...</Text>
            </SafeAreaView>
        );
    }

    // ---------------- ERROR ----------------
    if (error) {
        return (
            <SafeAreaView style={styles.center}>
                <Text style={{ color: "red" }}>{error}</Text>
                <TouchableOpacity onPress={() => fetchTasks(true)} style={styles.retryBtn}>
                    <Text style={{ color: "#fff" }}>Retry</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }
    const completedCount = tasks.filter(t => t.status === "completed").length;
    const pendingCount = tasks.filter(t => t.status === "pending").length;
    const totalCount = tasks.length;
    return (
        <SafeAreaView style={styles.container}>
            <ScrollView
                contentContainerStyle={{
                    paddingTop: height * 0.08,
                    paddingBottom: height * 0.14,
                }}
            >
                <View style={styles.topHeader}>
                    <View style={styles.profileCard}>
                        <TouchableOpacity
                            style={styles.profileContent}
                            onPress={() => setCaregiverModal(true)}
                            activeOpacity={0.8}
                        >
                            <Ionicons
                                name="person-circle"
                                size={54}
                                color="#2563eb"
                            />

                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={styles.welcomeText}>
                                    Welcome Back
                                </Text>

                                <Text style={styles.profileName}>
                                    {patientName}
                                </Text>

                                <Text style={styles.viewCaregiverText}>
                                    View Caregiver Details
                                </Text>
                            </View>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.actionRow}>
                        <TouchableOpacity
                            style={styles.circleBtn}
                            onPress={handleShowQr}
                        >
                            {loadingQr ? (
                                <ActivityIndicator size="small" />
                            ) : (
                                <Ionicons
                                    name="qr-code-outline"
                                    size={22}
                                    color="#111827"
                                />
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.circleBtn}
                            onPress={handleRefresh}

                            disabled={refreshing}
                        >
                            {refreshing ? (
                                <ActivityIndicator size="small" color="#111827" />
                            ) : (
                                <Ionicons
                                    name="refresh-outline"
                                    size={22}
                                    color="#111827"
                                />
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.circleBtn}
                            onPress={handleLogout}
                        >
                            <Ionicons
                                name="log-out-outline"
                                size={22}
                                color="#dc2626"
                            />
                        </TouchableOpacity>
                    </View>
                </View>
                <View style={{ paddingHorizontal: width * 0.05 }}>

                    <StatsHeader
                        completed={completedCount}
                        pending={pendingCount}   // 👈 add this
                        total={totalCount}
                        title="Client Dashboard"

                    />
                    {/* -------------------------------- */}
                    {/* SELECTED DATE */}
                    {/* -------------------------------- */}

                    <View style={styles.selectedDateCard}>

                        <View style={styles.selectedDateInfo}>

                            <Ionicons
                                name="calendar-outline"
                                size={22}
                                color="#2563eb"
                            />

                            <View
                                style={{
                                    flex: 1,
                                    marginLeft: 10,
                                }}
                            >

                                <Text
                                    style={styles.selectedDateLabel}
                                >
                                    {isHistoricalDate
                                        ? "Historical tasks"
                                        : "Today's tasks"}
                                </Text>

                                <Text
                                    style={styles.selectedDateText}
                                >
                                    {formatDateForDisplay(
                                        selectedDate
                                    )}
                                </Text>

                            </View>

                        </View>


                        <TouchableOpacity
                            style={styles.changeDateButton}
                            onPress={() =>
                                setDatePickerVisible(true)
                            }
                        >
                            <Ionicons
                                name="calendar"
                                size={17}
                                color="#2563eb"
                            />

                            <Text
                                style={styles.changeDateText}
                            >
                                Change
                            </Text>
                        </TouchableOpacity>

                    </View>

                    <TouchableOpacity
                        style={styles.reportCard}
                        activeOpacity={0.9}
                        onPress={() =>
                            router.push({
                                pathname: "/(patient)/report",
                                params: {
                                    patientName: patientName,
                                },
                            })
                        }

                    >
                        <View style={styles.reportIconContainer}>
                            <Ionicons
                                name="document-text"
                                size={30}
                                color="#2563eb"
                            />
                        </View>

                        <Text style={styles.reportTitle}>
                            View Daily Reports
                        </Text>

                        <Ionicons
                            name="chevron-forward"
                            size={24}
                            color="#2563eb"
                        />

                    </TouchableOpacity>

                    {/* SPEECH TO TASK */}
                    <SpeechToTaskButton
                        disabled={isHistoricalDate}
                        onTranscript={(text) => {
                            // Update the existing description field as speech is recognized.
                            setTaskInput(text);
                        }}
                        onTranscriptComplete={(text) => {
                            const description = text.trim();

                            if (!description) {
                                return;
                            }

                            // Populate the existing task description.
                            setTaskInput(description);

                            // Open the existing Create New Task modal automatically.
                            setModalVisible(true);
                        }}
                    />

                    {/* GROUPED TASKS */}
                    {categoryOrder
                        .filter((category) => grouped[category]?.length > 0)
                        .map((category) => (
                            <View key={category} style={styles.categoryBlock}>

                                <View style={styles.categoryHeader}>
                                    <Text style={styles.categoryTitle}>
                                        {formatCategory(category)}
                                    </Text>

                                    <View style={styles.countBadge}>
                                        <Text style={styles.countText}>
                                            {grouped[category].length}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.taskList}>
                                    {grouped[category].map((task) => (
                                        <View key={task.assignment_id} style={styles.taskWrapper}>

                                            <TaskCard
                                                task={{
                                                    id: task.assignment_id,
                                                    title: stripScheduleTag(
                                                        task.task.description
                                                    ),
                                                    completed: task.status === "completed",
                                                    time: task.task.scheduled_time,
                                                    category: task.task.task_category,
                                                    scheduleLabel: formatLocalScheduleLabel(
                                                        resolveSingleTaskScheduleSync(
                                                            localSchedules,
                                                            task
                                                        ),
                                                        task.task.scheduled_time
                                                    ),
                                                }}
                                                onToggle={() => {
                                                    if (task.status !== "completed") return;
                                                }}
                                                onSchedulePress={
                                                    !isHistoricalDate &&
                                                    task.status === "pending"
                                                        ? () => openEditScheduleModal(task)
                                                        : undefined
                                                }
                                            />

                                            {/* ✅ OBSERVATION SECTION */}
                                            {(task.observation || task.photo_evidence) && (
                                                <View style={styles.observationContainer}>

                                                    <View style={styles.observationHeader}>
                                                        <Ionicons
                                                            name="document-text-outline"
                                                            size={16}
                                                            color="#0369a1"
                                                        />
                                                        <Text style={styles.observationLabel}>
                                                            Caregiver Details
                                                        </Text>
                                                    </View>

                                                    {/* Observation Button */}
                                                    {task.observation && (
                                                        <TouchableOpacity
                                                            style={styles.observationBtn}
                                                            onPress={() => {
                                                                setSelectedObservation(task.observation!);
                                                                setObservationModal(true);
                                                            }}
                                                        >
                                                            <Ionicons
                                                                name="eye-outline"
                                                                size={16}
                                                                color="#fff"
                                                            />
                                                            <Text style={styles.observationText}>
                                                                View Observation
                                                            </Text>
                                                        </TouchableOpacity>
                                                    )}

                                                    {/* Image Button */}
                                                    {task.photo_evidence && (
                                                        <TouchableOpacity
                                                            style={[
                                                                styles.observationBtn,
                                                                task.observation ? { marginTop: 8 } : null,
                                                            ]}
                                                            onPress={() => {
                                                                setSelectedImageUrl(task.photo_evidence!);
                                                                setImageModalError("");
                                                                setImageModalLoading(true);
                                                                setImageModal(true);
                                                            }}
                                                        >
                                                            <Ionicons
                                                                name="image-outline"
                                                                size={16}
                                                                color="#fff"
                                                            />
                                                            <Text style={styles.observationText}>
                                                                View Image
                                                            </Text>
                                                        </TouchableOpacity>
                                                    )}

                                                </View>
                                            )}
                                        </View>

                                    ))}
                                </View>

                            </View>
                        ))}

                </View>
            </ScrollView>

            {/* FEEDBACK FLOATING ACTION BUTTON */}
            <TouchableOpacity
                onPress={handleOpenFeedback}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Give feedback"
                style={{
                    position: "absolute",
                    right: 25,
                    bottom: 105,
                    width: 50,
                    height: 50,
                    borderRadius: 23,
                    backgroundColor: "#0f766e",
                    alignItems: "center",
                    justifyContent: "center",
                    elevation: 5,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.2,
                    shadowRadius: 4,
                    zIndex: 10,
                }}
            >
                <Ionicons
                    name="chatbubble-ellipses-outline"
                    size={23}
                    color="#ffffff"
                />
            </TouchableOpacity>

            {/* ➕ CREATE TASK FAB */}
            <TouchableOpacity
                style={[
                    styles.addFab,
                    isHistoricalDate &&
                    styles.disabledFab,
                ]}
                onPress={() => {

                    if (isHistoricalDate) {
                        return;
                    }

                    setModalVisible(true);
                }}
                disabled={isHistoricalDate}
            >
                <Text
                    style={[
                        styles.addIcon,
                        isHistoricalDate &&
                        styles.disabledFabIcon,
                    ]}
                >
                    ＋
                </Text>
            </TouchableOpacity>

            {/* 🚨 SOS BUTTON */}
            <TouchableOpacity
                style={styles.sosBtn}
                onPress={handleSOS}
                disabled={contactsLoading}
            >
                {contactsLoading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.sosText}>SOS</Text>
                )}
            </TouchableOpacity>

            {/* CREATE TASK MODAL */}
            <Modal
                visible={modalVisible}
                transparent
                animationType="slide"
                onRequestClose={closeCreateTaskModal}
            >

                <KeyboardAvoidingView
                    behavior={Platform.OS === "ios" ? "padding" : undefined}
                    style={styles.modalOverlay}
                >

                    <View style={styles.createTaskModalBox}>
                        <View style={styles.sheetHandle} />

                        {/* HEADER */}
                        <View style={styles.createTaskHeader}>

                            <Text style={styles.createTaskTitle}>
                                Create New Task
                            </Text>

                            <TouchableOpacity
                                onPress={closeCreateTaskModal}
                                style={styles.createTaskCloseBtn}
                            >
                                <Ionicons
                                    name="close"
                                    size={22}
                                    color="#111827"
                                />
                            </TouchableOpacity>

                        </View>

                        <ScrollView
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={{ paddingBottom: 8 }}
                        >

                            {/* TASK INPUT */}
                            <Text style={styles.inputLabel}>
                                Task Description
                            </Text>

                            <TextInput
                                placeholder="Enter task description..."
                                value={taskInput}
                                onChangeText={setTaskInput}
                                returnKeyType="done"
                                multiline
                                onBlur={() => {
                                    // treat as "done editing"
                                }}
                                style={styles.createTaskInput}
                                placeholderTextColor="#9ca3af"
                            />

                            {/* CATEGORY */}
                            <Text style={styles.inputLabel}>
                                Task Category
                            </Text>

                            <View style={styles.categoryContainer}>

                                {categoryOptions.map((item) => {

                                    const selected =
                                        selectedCategory === item.value;

                                    return (

                                        <TouchableOpacity
                                            key={item.value}
                                            activeOpacity={0.85}
                                            style={[
                                                styles.categoryOption,
                                                selected &&
                                                styles.categoryOptionActive
                                            ]}
                                            onPress={() =>
                                                handleSelectCategory(item.value)
                                            }
                                        >

                                            <View
                                                style={[
                                                    styles.radioOuter,
                                                    selected &&
                                                    styles.radioOuterActive
                                                ]}
                                            >
                                                {selected && (
                                                    <View
                                                        style={styles.radioInner}
                                                    />
                                                )}
                                            </View>

                                            <View
                                                style={[
                                                    styles.categoryIconBadge,
                                                    selected &&
                                                    styles.categoryIconBadgeActive,
                                                ]}
                                            >
                                                <Ionicons
                                                    name={item.icon}
                                                    size={18}
                                                    color={
                                                        selected
                                                            ? "#2563eb"
                                                            : "#6b7280"
                                                    }
                                                />
                                            </View>

                                            <View style={styles.categoryTextBlock}>
                                                <Text
                                                    style={[
                                                        styles.categoryOptionText,
                                                        selected &&
                                                        styles.categoryOptionTextActive
                                                    ]}
                                                >
                                                    {item.label}
                                                </Text>
                                                <Text
                                                    style={styles.categoryOptionSubtitle}
                                                >
                                                    {item.subtitle}
                                                </Text>
                                            </View>

                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* CATEGORY-AWARE LOCAL SCHEDULE PICKER */}
                            <TaskSchedulePicker
                                category={selectedCategory}
                                selectedDate={taskScheduleDate}
                                selectedTime={taskScheduleTime}
                                onChangeDate={setTaskScheduleDate}
                                onChangeTime={setTaskScheduleTime}
                            />

                            {/* CREATE BUTTON */}
                            <TouchableOpacity
                                onPress={handleCreateTask}
                                style={[
                                    styles.createTaskBtn,
                                    isHistoricalDate &&
                                    styles.disabledCreateTaskBtn,
                                ]}
                                disabled={
                                    creating ||
                                    isHistoricalDate
                                }
                                activeOpacity={0.85}
                            >

                                {creating ? (
                                    <ActivityIndicator color="#fff" />
                                ) : (
                                    <>
                                        <Ionicons
                                            name="add-circle-outline"
                                            size={20}
                                            color="#fff"
                                        />

                                        <Text style={styles.createTaskBtnText}>
                                            Create Task
                                        </Text>
                                    </>
                                )}

                            </TouchableOpacity>

                        </ScrollView>

                    </View>

                </KeyboardAvoidingView>
            </Modal>

            {/* EDIT LOCAL SCHEDULE MODAL */}
            <Modal
                visible={Boolean(editingScheduleTask)}
                transparent
                animationType="slide"
                onRequestClose={() => setEditingScheduleTask(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.createTaskModalBox}>
                        <View style={styles.sheetHandle} />

                        <View style={styles.createTaskHeader}>
                            <Text style={styles.createTaskTitle}>
                                Schedule Task Time
                            </Text>
                            <TouchableOpacity
                                onPress={() => setEditingScheduleTask(null)}
                                style={styles.createTaskCloseBtn}
                            >
                                <Ionicons
                                    name="close"
                                    size={22}
                                    color="#111827"
                                />
                            </TouchableOpacity>
                        </View>

                        {editingScheduleTask && (
                            <ScrollView
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={{ paddingBottom: 8 }}
                            >
                                <Text
                                    style={styles.editScheduleTaskTitle}
                                    numberOfLines={2}
                                >
                                    {stripScheduleTag(
                                        editingScheduleTask.task.description
                                    )}
                                </Text>

                                <TaskSchedulePicker
                                    category={normalizeCategory(
                                        editingScheduleTask.task.task_category
                                    )}
                                    selectedDate={editScheduleDate}
                                    selectedTime={editScheduleTime}
                                    onChangeDate={setEditScheduleDate}
                                    onChangeTime={setEditScheduleTime}
                                />

                                <View style={styles.editScheduleActions}>
                                    <TouchableOpacity
                                        onPress={() => setEditingScheduleTask(null)}
                                        style={styles.editScheduleCancelBtn}
                                    >
                                        <Text style={styles.editScheduleCancelText}>
                                            Cancel
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        onPress={handleSaveEditedSchedule}
                                        disabled={savingEditSchedule}
                                        style={styles.editScheduleSaveBtn}
                                    >
                                        {savingEditSchedule ? (
                                            <ActivityIndicator color="#fff" />
                                        ) : (
                                            <>
                                                <Ionicons
                                                    name="checkmark-circle-outline"
                                                    size={18}
                                                    color="#fff"
                                                />
                                                <Text style={styles.createTaskBtnText}>
                                                    Save Locally
                                                </Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>
            <Modal visible={caregiverModal} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setCaregiverModal(false)}
                >
                    <TouchableOpacity
                        activeOpacity={1}
                        style={styles.caregiverModalCard}
                        onPress={() => { }}
                    >
                        <View style={styles.caregiverHeader}>
                            <Ionicons
                                name="medical"
                                size={28}
                                color="#2563eb"
                            />

                            <Text style={styles.caregiverTitle}>
                                Caregiver Details
                            </Text>

                            <TouchableOpacity
                                onPress={() => setCaregiverModal(false)}
                                style={styles.caregiverCloseBtn}
                            >
                                <Ionicons
                                    name="close"
                                    size={22}
                                    color="#6b7280"
                                />
                            </TouchableOpacity>
                        </View>

                        {caregiver ? (
                            <>
                                <View style={styles.caregiverAvatar}>
                                    <Ionicons
                                        name="person"
                                        size={42}
                                        color="#2563eb"
                                    />
                                </View>

                                <View style={styles.infoCard}>
                                    <View style={styles.infoRow}>
                                        <Ionicons
                                            name="person-outline"
                                            size={20}
                                            color="#2563eb"
                                        />
                                        <View style={styles.infoContent}>
                                            <Text style={styles.infoLabel}>Full Name</Text>
                                            <Text style={styles.infoValue}>
                                                {caregiver.name}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.infoDivider} />

                                    <View style={styles.infoRow}>
                                        <Ionicons
                                            name="call-outline"
                                            size={20}
                                            color="#16a34a"
                                        />
                                        <View style={styles.infoContent}>
                                            <Text style={styles.infoLabel}>Phone Number</Text>
                                            <Text style={styles.infoValue}>
                                                {caregiver.phone}
                                            </Text>
                                        </View>
                                    </View>
                                </View>
                            </>
                        ) : (
                            <View style={styles.emptyState}>
                                <Ionicons
                                    name="person-remove-outline"
                                    size={52}
                                    color="#9ca3af"
                                />
                                <Text style={styles.emptyTitle}>
                                    No Caregiver Assigned
                                </Text>
                                <Text style={styles.emptySubtitle}>
                                    A caregiver will appear here once assigned.
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>
            <Modal visible={observationModal} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.modalOverlay}
                    onPress={() => setObservationModal(false)}
                    activeOpacity={1}
                >
                    <View style={styles.modalBox}>
                        <Text style={styles.modalTitle}>Observation</Text>

                        <Text style={styles.detailText}>
                            {selectedObservation}
                        </Text>
                    </View>
                </TouchableOpacity>
            </Modal>
            <Modal visible={imageModal} transparent animationType="fade" onRequestClose={() => {
                setImageModal(false);
                setImageModalLoading(false);
                setImageModalError("");
            }}>
                <View style={styles.imageModalBackdrop}>
                    <TouchableOpacity
                        style={styles.imageCloseBtn}
                        onPress={() => {
                            setImageModal(false);
                            setImageModalLoading(false);
                            setImageModalError("");
                        }}
                    >
                        <Ionicons name="close" size={32} color="#fff" />
                    </TouchableOpacity>

                    <View style={styles.imageModalContent}>
                        {imageModalLoading && (
                            <View style={styles.imageLoaderOverlay}>
                                <ActivityIndicator size="large" color="#fff" />
                                <Text style={styles.imageLoaderText}>Loading image...</Text>
                            </View>
                        )}

                        {imageModalError ? (
                            <Text style={styles.imageErrorText}>{imageModalError}</Text>
                        ) : selectedImageUrl ? (
                            <Image
                                source={{ uri: selectedImageUrl }}
                                style={styles.patientImage}
                                resizeMode="contain"
                                onLoadStart={() => setImageModalLoading(true)}
                                onLoadEnd={() => setImageModalLoading(false)}
                                onError={() => {
                                    setImageModalLoading(false);
                                    setImageModalError("Unable to load image.");
                                }}
                            />
                        ) : null}
                    </View>
                </View>
            </Modal>
            <Modal
                visible={qrModalVisible}
                transparent
                animationType="fade"
            >
                <View style={styles.qrOverlay}>

                    <View style={styles.qrModalCard}>

                        <TouchableOpacity
                            style={styles.qrClose}
                            onPress={() => setQrModalVisible(false)}
                        >
                            <Ionicons
                                name="close"
                                size={24}
                                color="#6b7280"
                            />
                        </TouchableOpacity>

                        <Ionicons
                            name="qr-code"
                            size={40}
                            color="#2563eb"
                        />

                        <Text style={styles.qrTitle}>
                            Patient QR Code
                        </Text>

                        <Text style={styles.qrSubtitle}>
                            Show this QR to the caregiver
                        </Text>

                        {qrCodeUrl ? (
                            <Image
                                source={{ uri: qrCodeUrl }}
                                style={styles.qrImage}
                                resizeMode="contain"
                            />
                        ) : (
                            <View style={styles.emptyQrContainer}>
                                <Ionicons
                                    name="alert-circle-outline"
                                    size={40}
                                    color="#ef4444"
                                />

                                <Text style={styles.emptyQrText}>
                                    QR Code Not Available
                                </Text>
                            </View>
                        )}

                        <TouchableOpacity
                            style={styles.qrButton}
                            onPress={() => setQrModalVisible(false)}
                        >
                            <Text style={styles.qrButtonText}>
                                Close
                            </Text>
                        </TouchableOpacity>

                    </View>

                </View>
            </Modal>
            <Modal
                visible={contactsVisible}
                transparent
                animationType="slide"
                onRequestClose={() =>
                    setContactsVisible(false)
                }
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.bottomSheet}>

                        <View style={styles.sheetHandle} />

                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>
                                Emergency Contacts
                            </Text>

                            <TouchableOpacity
                                onPress={() =>
                                    setContactsVisible(false)
                                }
                            >
                                <Text style={styles.closeText}>
                                    Close
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {contactsError ? (
                            <View style={styles.errorContainer}>
                                <Text style={styles.errorTitle}>
                                    Unable to load contacts
                                </Text>

                                <Text style={styles.errorMessage}>
                                    {contactsError}
                                </Text>
                            </View>
                        ) : contacts.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>
                                    No emergency contacts found.
                                </Text>
                            </View>
                        ) : (
                            <FlatList
                                data={contacts}
                                keyExtractor={(_, index) =>
                                    index.toString()
                                }
                                showsVerticalScrollIndicator={false}
                                renderItem={({ item }) => (
                                    <View
                                        style={
                                            styles.contactCard
                                        }
                                    >
                                        <View>
                                            <Text
                                                style={
                                                    styles.contactName
                                                }
                                            >
                                                {item.contact_name ||
                                                    "Family Contact"}
                                            </Text>

                                            <Text
                                                style={
                                                    styles.contactPhone
                                                }
                                            >
                                                {
                                                    item.phone_number
                                                }
                                            </Text>
                                        </View>

                                        <TouchableOpacity
                                            onPress={() =>
                                                Linking.openURL(
                                                    `tel:${item.phone_number}`
                                                )
                                            }
                                            style={
                                                styles.callButton
                                            }
                                        >
                                            <Text
                                                style={
                                                    styles.callButtonText
                                                }
                                            >
                                                Call
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                )}
                            />
                        )}
                    </View>
                </View>
            </Modal>
            {/* -------------------------------- */}
            {/* DATE PICKER */}
            {/* -------------------------------- */}

            {datePickerVisible && (
                <DateTimePicker
                    value={getDateObject(selectedDate)}
                    mode="date"
                    display={
                        Platform.OS === "ios"
                            ? "spinner"
                            : "default"
                    }
                    maximumDate={
                        getDateObject(todayString)
                    }
                    onChange={
                        handleDateChange
                    }
                />
            )}

        </SafeAreaView>
    );
}


