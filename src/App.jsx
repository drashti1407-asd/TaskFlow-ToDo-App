
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  ListTodo,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Bell,
  Settings,
  Search,
  Plus,
  Menu,
  X,
  CheckCheck,
  Pencil,
  Trash2,
  Save,
  Paperclip,
  MessageCircle,
  Download,
  Eye,
  Send,
  FileText,
  GripVertical,
} from "lucide-react";

import tasks from "./data/tasks";
import "./App.css";

// Keep older saved tasks compatible with the new comments and attachments fields.
const normalizeTask = (task) => ({
  ...task,
  completed: Boolean(task.completed),
  comments: Array.isArray(task.comments) ? task.comments : [],
  attachments: Array.isArray(task.attachments) ? task.attachments : [],
});

// Attachments are stored as Blob objects in IndexedDB (not localStorage).
// This lets task data stay small while the actual files remain available.
const TASK_FILES_DB = "taskflowFilesDB";
const TASK_FILES_STORE = "taskFiles";

function openTaskFilesDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("Your browser does not support file storage."));
      return;
    }

    const request = window.indexedDB.open(TASK_FILES_DB, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(TASK_FILES_STORE)) {
        database.createObjectStore(TASK_FILES_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveTaskFile(fileRecord) {
  const database = await openTaskFilesDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(TASK_FILES_STORE, "readwrite");
    transaction.objectStore(TASK_FILES_STORE).put(fileRecord);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error); };
  });
}

async function getTaskFile(fileId) {
  const database = await openTaskFilesDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(TASK_FILES_STORE, "readonly");
    const request = transaction.objectStore(TASK_FILES_STORE).get(fileId);
    request.onsuccess = () => { database.close(); resolve(request.result || null); };
    request.onerror = () => { database.close(); reject(request.error); };
  });
}

async function removeTaskFile(fileId) {
  const database = await openTaskFilesDB();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(TASK_FILES_STORE, "readwrite");
    transaction.objectStore(TASK_FILES_STORE).delete(fileId);
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onerror = () => { database.close(); reject(transaction.error); };
  });
}

function formatFileSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Date helpers use local calendar dates (not UTC) to avoid off-by-one dates.
const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const addDaysToDateString = (dateString, days) => {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
};

const formatDueDate = (dateString) => {
  if (!dateString) return "";
  const date = new Date(`${dateString}T12:00:00`);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const getDueDateInfo = (dateString) => {
  if (!dateString) return null;
  const today = getLocalDateString();
  const tomorrow = addDaysToDateString(today, 1);

  if (dateString < today) return { label: `Overdue · ${formatDueDate(dateString)}`, className: "due-overdue" };
  if (dateString === today) return { label: "Due today", className: "due-today" };
  if (dateString === tomorrow) return { label: "Due tomorrow", className: "due-tomorrow" };
  return { label: `Due ${formatDueDate(dateString)}`, className: "due-upcoming" };
};

function App() {
  const [activePage, setActivePage] = useState("Overview");
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 760);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => getLocalDateString());
  const [draggingTaskId, setDraggingTaskId] = useState(null);

  // Light / Night theme (saved in the browser)
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("taskflowTheme") || "light";
  });

  useEffect(() => {
    localStorage.setItem("taskflowTheme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((currentTheme) =>
      currentTheme === "light" ? "dark" : "light"
    );
  };

  // Close the sidebar after selecting a page on small screens.
  const handleSidebarNavigation = (pageName) => {
    setActivePage(pageName);
    if (window.innerWidth <= 760) {
      setSidebarOpen(false);
    }
  };

  const [searchTerm, setSearchTerm] = useState("");
  const [taskFilter, setTaskFilter] = useState("All");

  // Add task form
  const [showAddTaskForm, setShowAddTaskForm] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [newTaskDay, setNewTaskDay] = useState("Today");
  const [newTaskDueDate, setNewTaskDueDate] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState("Medium");

  const closeAddTaskForm = () => {
    setShowAddTaskForm(false);
    setNewTaskTitle("");
    setNewTaskDescription("");
    setNewTaskDay("Today");
    setNewTaskDueDate("");
    setNewTaskPriority("Medium");
  };

  // Edit task state
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDay, setEditDay] = useState("Today");
  const [editTaskDueDate, setEditTaskDueDate] = useState("");
  const [editPriority, setEditPriority] = useState("Medium");

  // Comment text currently being typed in the task details popup.
  const [commentText, setCommentText] = useState("");
  const [isSavingFiles, setIsSavingFiles] = useState(false);

  // Load saved tasks
  const [taskItems, setTaskItems] = useState(() => {
    try {
      const savedTasks = localStorage.getItem("todoTasks");

      if (savedTasks) {
        return JSON.parse(savedTasks).map(normalizeTask);
      }
    } catch (error) {
      console.error("Unable to load saved tasks:", error);
    }

    return tasks.map((task) => normalizeTask({
      ...task,
      completed: false,
    }));
  });

  // Browser notification permission for due-date reminders.
  const [notificationPermission, setNotificationPermission] = useState(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission
  );

  // Save tasks whenever they change
  useEffect(() => {
    localStorage.setItem(
      "todoTasks",
      JSON.stringify(taskItems)
    );
  }, [taskItems]);

  // Task progress
  const completedTasks = taskItems.filter(
    (task) => task.completed
  ).length;

  const totalTasks = taskItems.length;

  const progress =
    totalTasks === 0
      ? 0
      : Math.round((completedTasks / totalTasks) * 100);

  const todayDate = getLocalDateString();
  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const calendarMonthLabel = calendarMonth.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const firstCalendarDay = new Date(calendarYear, calendarMonthIndex, 1);
  const calendarDaysInMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const calendarStartOffset = firstCalendarDay.getDay();
  const calendarCells = Array.from(
    { length: calendarStartOffset + calendarDaysInMonth },
    (_, index) => index < calendarStartOffset ? null : new Date(calendarYear, calendarMonthIndex, index - calendarStartOffset + 1)
  );
  const selectedDateTasks = taskItems.filter((task) => task.dueDate === selectedCalendarDate);

  const changeCalendarMonth = (monthOffset) => {
    const nextMonth = new Date(calendarYear, calendarMonthIndex + monthOffset, 1);
    setCalendarMonth(nextMonth);
    setSelectedCalendarDate(getLocalDateString(nextMonth));
  };

  const goToCalendarToday = () => {
    const now = new Date();
    setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedCalendarDate(getLocalDateString(now));
  };

  const openCalendarAddTask = () => {
    setNewTaskTitle("");
    setNewTaskDescription("");
    setNewTaskDueDate(selectedCalendarDate);
    setNewTaskDay(selectedCalendarDate === todayDate ? "Today" : selectedCalendarDate === addDaysToDateString(todayDate, 1) ? "Tomorrow" : "Later");
    setNewTaskPriority("Medium");
    setTaskFilter("All");
    setSearchTerm("");
    setShowAddTaskForm(true);
  };
  const overdueTasks = taskItems.filter(
    (task) => !task.completed && task.dueDate && task.dueDate < todayDate
  );
  const dueTodayTasks = taskItems.filter(
    (task) => !task.completed && task.dueDate === todayDate
  );
  const upcomingDueTasks = taskItems.filter(
    (task) => !task.completed && task.dueDate && task.dueDate > todayDate
  );

  // Complete or uncomplete task
  const toggleTask = (taskId) => {
    setTaskItems((previousTasks) =>
      previousTasks.map((task) =>
        task.id === taskId
          ? { ...task, completed: !task.completed }
          : task
      )
    );
  };

  // Ask for browser permission only after the user presses the Settings button.
  const enableDueDateReminders = async () => {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    } catch (error) {
      console.error("Unable to request notification permission:", error);
      setNotificationPermission(Notification.permission);
    }
  };

  // While TaskFlow is open, check due and overdue tasks once per minute.
  // Each task/date combination is notified only once in this browser.
  useEffect(() => {
    const checkDueDateReminders = () => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

      const today = getLocalDateString();
      let sentReminders = {};
      try {
        sentReminders = JSON.parse(localStorage.getItem("taskflowDueReminderSent") || "{}");
      } catch (error) {
        console.error("Unable to read reminder history:", error);
      }

      taskItems.forEach((task) => {
        if (task.completed || !task.dueDate || task.dueDate > today) return;
        const reminderKey = `${task.id}:${task.dueDate}`;
        if (sentReminders[reminderKey]) return;

        const isOverdue = task.dueDate < today;
        const notification = new Notification(
          isOverdue ? "TaskFlow · Overdue task" : "TaskFlow · Due today",
          { body: `${task.title}${isOverdue ? ` was due ${formatDueDate(task.dueDate)}.` : " is due today."}` }
        );
        notification.onclick = () => {
          window.focus();
          setActivePage("My Tasks");
          notification.close();
        };
        sentReminders[reminderKey] = new Date().toISOString();
      });

      try {
        localStorage.setItem("taskflowDueReminderSent", JSON.stringify(sentReminders));
      } catch (error) {
        console.error("Unable to save reminder history:", error);
      }
    };

    checkDueDateReminders();
    const reminderInterval = window.setInterval(checkDueDateReminders, 60 * 1000);
    return () => window.clearInterval(reminderInterval);
  }, [taskItems]);

  // Drag-and-drop sorting. The new task order is saved by the existing
  // todoTasks localStorage effect, so it remains after refreshing the app.
  const handleTaskDragStart = (event, taskId) => {
    setDraggingTaskId(taskId);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(taskId));
  };

  const handleTaskDragOver = (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const handleTaskDrop = (event, targetTaskId) => {
    event.preventDefault();
    const transferredTaskId = event.dataTransfer.getData("text/plain");
    const sourceTaskId = transferredTaskId || draggingTaskId;
    if (sourceTaskId === null || String(sourceTaskId) === String(targetTaskId)) {
      setDraggingTaskId(null);
      return;
    }

    setTaskItems((previousTasks) => {
      const sourceIndex = previousTasks.findIndex((task) => String(task.id) === String(sourceTaskId));
      const targetIndex = previousTasks.findIndex((task) => String(task.id) === String(targetTaskId));
      if (sourceIndex < 0 || targetIndex < 0) return previousTasks;

      const reorderedTasks = [...previousTasks];
      const [movedTask] = reorderedTasks.splice(sourceIndex, 1);
      reorderedTasks.splice(targetIndex, 0, movedTask);
      return reorderedTasks;
    });
    setDraggingTaskId(null);
  };

  // Add new task
  const handleAddTask = (event) => {
    event.preventDefault();

    if (!newTaskTitle.trim()) {
      alert("Please enter a task title.");
      return;
    }

    const newTask = {
      id: Date.now(),
      title: newTaskTitle.trim(),
      description: newTaskDescription.trim(),
      day: newTaskDay,
      dueDate: newTaskDueDate,
      priority: newTaskPriority,
      completed: false,
      comments: [],
      attachments: [],
    };

    setTaskItems((previousTasks) => [
      newTask,
      ...previousTasks,
    ]);

    setNewTaskTitle("");
    setNewTaskDescription("");
    setNewTaskDay("Today");
    setNewTaskDueDate("");
    setNewTaskPriority("Medium");
    setShowAddTaskForm(false);
    setTaskFilter("All");
    setSearchTerm("");
  };

  // Start editing a task
  const startEditTask = (task) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDescription(task.description);
    setEditDay(task.day);
    setEditTaskDueDate(task.dueDate || "");
    setEditPriority(task.priority || "Medium");
    setCommentText("");
  };

  // Save edited task
  const saveEditTask = (event) => {
    event.preventDefault();

    if (!editTitle.trim()) {
      alert("Task title cannot be empty.");
      return;
    }

    setTaskItems((previousTasks) =>
      previousTasks.map((task) =>
        task.id === editingTaskId
          ? {
              ...task,
              title: editTitle.trim(),
              description: editDescription.trim(),
              day: editDay,
              dueDate: editTaskDueDate,
              priority: editPriority,
            }
          : task
      )
    );

    setEditingTaskId(null);
  };

  // Cancel editing
  const cancelEditTask = () => {
    setEditingTaskId(null);
    setEditTitle("");
    setEditDescription("");
    setEditDay("Today");
    setEditTaskDueDate("");
    setEditPriority("Medium");
  };

  // Helpful keyboard shortcuts: Ctrl/Cmd + K focuses search, Ctrl/Cmd + Shift + A
  // opens the task form, and Escape closes any open dialog or mobile sidebar.
  useEffect(() => {
    const handleKeyboardShortcuts = (event) => {
      const modifierPressed = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (modifierPressed && key === "k") {
        event.preventDefault();
        document.querySelector(".search-box input")?.focus();
      }

      if (modifierPressed && event.shiftKey && key === "a") {
        event.preventDefault();
        setActivePage("My Tasks");
        setShowAddTaskForm(true);
        setSidebarOpen(false);
      }

      if (event.key === "Escape") {
        if (showAddTaskForm) {
          setShowAddTaskForm(false);
          setNewTaskTitle("");
          setNewTaskDescription("");
          setNewTaskDay("Today");
          setNewTaskDueDate("");
          setNewTaskPriority("Medium");
        }

        if (editingTaskId !== null) {
          setEditingTaskId(null);
          setEditTitle("");
          setEditDescription("");
          setEditDay("Today");
          setEditTaskDueDate("");
          setEditPriority("Medium");
        }

        if (window.innerWidth <= 760) {
          setSidebarOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyboardShortcuts);
    return () => window.removeEventListener("keydown", handleKeyboardShortcuts);
  }, [showAddTaskForm, editingTaskId]);

  // Delete task
  const deleteTask = (taskId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this task?"
    );

    if (!confirmed) {
      return;
    }

    const taskToDelete = taskItems.find((task) => task.id === taskId);

    // Remove any stored file blobs belonging to this task as well.
    (taskToDelete?.attachments || []).forEach((attachment) => {
      removeTaskFile(attachment.id).catch((error) =>
        console.error("Unable to clean up task attachment:", error)
      );
    });

    setTaskItems((previousTasks) =>
      previousTasks.filter((task) => task.id !== taskId)
    );

    if (editingTaskId === taskId) {
      cancelEditTask();
    }
  };

  // Add comments to the currently opened task.
  const addTaskComment = (event) => {
    event?.preventDefault();
    const cleanComment = commentText.trim();
    if (!cleanComment || editingTaskId === null) return;

    const newComment = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      text: cleanComment,
      createdAt: new Date().toISOString(),
    };

    setTaskItems((previousTasks) =>
      previousTasks.map((task) =>
        task.id === editingTaskId
          ? { ...task, comments: [...(task.comments || []), newComment] }
          : task
      )
    );
    setCommentText("");
  };

  // Save selected files in IndexedDB and keep only their details in the task.
  const handleTaskFiles = async (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selectedFiles.length || editingTaskId === null) return;

    const maxFileSize = 10 * 1024 * 1024; // 10 MB per file
    const savedFileDetails = [];
    setIsSavingFiles(true);

    try {
      for (const file of selectedFiles) {
        if (file.size > maxFileSize) {
          alert(`${file.name} is larger than 10 MB. Please choose a smaller file.`);
          continue;
        }

        const fileId = `${editingTaskId}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        await saveTaskFile({ id: fileId, blob: file, name: file.name, type: file.type });

        savedFileDetails.push({
          id: fileId,
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          addedAt: new Date().toISOString(),
        });
      }

      if (savedFileDetails.length) {
        setTaskItems((previousTasks) =>
          previousTasks.map((task) =>
            task.id === editingTaskId
              ? { ...task, attachments: [...(task.attachments || []), ...savedFileDetails] }
              : task
          )
        );
      }
    } catch (error) {
      console.error("Unable to save attachment:", error);
      alert("Could not save the file. Your browser storage may be full or unavailable.");
    } finally {
      setIsSavingFiles(false);
    }
  };

  // Open a file in a new browser tab so supported file types can be viewed.
  // Open the tab before awaiting IndexedDB to avoid popup blocking.
  const openTaskAttachment = async (attachment) => {
    const previewWindow = window.open("about:blank", "_blank");

    if (!previewWindow) {
      alert("Your browser blocked the preview window. Please allow pop-ups and try again.");
      return;
    }

    try {
      const storedFile = await getTaskFile(attachment.id);
      if (!storedFile || !storedFile.blob) {
        previewWindow.close();
        alert("This attachment is not available in this browser storage.");
        return;
      }

      const fileUrl = URL.createObjectURL(storedFile.blob);
      previewWindow.location.href = fileUrl;
      // Keep the object URL alive while the preview tab is open.
      // The browser releases it when the page/session is closed.
    } catch (error) {
      previewWindow.close();
      console.error("Unable to open attachment:", error);
      alert("Unable to open this file. Try downloading it instead.");
    }
  };

  // Download a file from the browser's local attachment storage.
  const downloadTaskAttachment = async (attachment) => {
    try {
      const storedFile = await getTaskFile(attachment.id);
      if (!storedFile || !storedFile.blob) {
        alert("This attachment is not available in this browser storage.");
        return;
      }

      const fileUrl = URL.createObjectURL(storedFile.blob);
      const downloadLink = document.createElement("a");
      downloadLink.href = fileUrl;
      downloadLink.download = storedFile.name || attachment.name;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (error) {
      console.error("Unable to download attachment:", error);
      alert("Unable to download this attachment.");
    }
  };

  // Remove an attachment from a task and from IndexedDB.
  const deleteTaskAttachment = async (attachment) => {
    const confirmed = window.confirm(`Remove ${attachment.name} from this task?`);
    if (!confirmed) return;

    setTaskItems((previousTasks) =>
      previousTasks.map((task) =>
        task.id === editingTaskId
          ? { ...task, attachments: (task.attachments || []).filter((file) => file.id !== attachment.id) }
          : task
      )
    );

    try {
      await removeTaskFile(attachment.id);
    } catch (error) {
      console.error("Unable to remove attachment data:", error);
    }
  };

  // Search and filter tasks
  const filteredTasks = taskItems.filter((task) => {
    const matchesSearch = task.title
      .toLowerCase()
      .includes(searchTerm.toLowerCase());

    const matchesFilter =
      taskFilter === "All" ||
      (taskFilter === "Pending" && !task.completed) ||
      (taskFilter === "Completed" && task.completed);

    return matchesSearch && matchesFilter;
  });

  // Notifications always reflect the latest task status.
  const pendingNotificationTasks = taskItems.filter(
    (task) => !task.completed
  );
  const visibleNotificationTasks = pendingNotificationTasks.filter((task) =>
    task.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Sidebar menu
  const menuItems = [
    { name: "Overview", icon: LayoutDashboard },
    { name: "My Tasks", icon: ListTodo },
    { name: "Calendar", icon: CalendarDays },
    { name: "Notifications", icon: Bell },
    { name: "Settings", icon: Settings },
  ];

  return (
    <div className={`app-container theme-${theme}`}>
      {/* Mobile backdrop closes the drawer when the outside area is clicked. */}
      {sidebarOpen && window.innerWidth <= 760 && (
        <button
          type="button"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`sidebar ${
          sidebarOpen ? "sidebar-open" : "sidebar-collapsed"
        }`}
      >
        <div className="sidebar-header">
          <div className="brand">
            <span className="brand-icon"><CheckCheck size={22} strokeWidth={2.5} /></span>
            <span className="brand-name">TaskFlow</span>
          </div>

          <button
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <p className="sidebar-label">MENU</p>

        <nav className="sidebar-menu">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                className={`menu-item ${
                  activePage === item.name ? "active" : ""
                }`}
                onClick={() => handleSidebarNavigation(item.name)}
                title={!sidebarOpen ? item.name : undefined}
                aria-label={item.name}
              >
                <Icon size={20} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <img
              className="sidebar-illustration"
              src="/sidebar-board.png"
              alt="Checklist illustration"
            />
            <p className="sidebar-tip-title">Stay productive!</p>
            <p className="sidebar-tip-message">You’ve got this ✨</p>
            <p className="sidebar-theme-status">
              {theme === "light" ? "Light Mode" : "Night Mode"}
            </p>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">
        {/* Header */}
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-toggle"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Toggle sidebar"
            >
              <Menu size={22} />
            </button>

            <h1>{activePage}</h1>
          </div>

          <div className="topbar-right">
            <div className="search-box">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search tasks... (Ctrl + K)"
                title="Keyboard shortcut: Ctrl/Cmd + K"
                value={searchTerm}
                onChange={(event) =>
                  setSearchTerm(event.target.value)
                }
              />
            </div>

            <button
              className="notification-button"
              onClick={() => handleSidebarNavigation("Notifications")}
              aria-label="Notifications"
            >
              <Bell size={20} />
              {pendingNotificationTasks.length > 0 && (
                <span className="notification-count" aria-label={`${pendingNotificationTasks.length} pending task notifications`}>
                  {pendingNotificationTasks.length > 99 ? "99+" : pendingNotificationTasks.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Dashboard */}
        <div className="dashboard-content">
          {activePage === "Overview" && (
            <>
          {/* Welcome */}
          <section className="welcome-section">
            <div>
              <p className="welcome-label">YOUR WORKSPACE</p>

              <div className="welcome-heading">
                <h2>Welcome!</h2>
              </div>

              <p className="welcome-description">
                Stay organized and make progress one task at a time.
              </p>

              <button
                className="add-task-button welcome-add-task-button"
                title="Keyboard shortcut: Ctrl/Cmd + Shift + A"
                onClick={() => setShowAddTaskForm(true)}
                type="button"
              >
                <Plus size={18} />
                <span>Add New Task</span>
              </button>
            </div>

            <img
              className="welcome-illustration"
              src="/welcome-laptop-plant.png"
              alt="Laptop, plant and coffee workspace"
            />
          </section>

          {/* Progress */}
          <section className="progress-section">
            <div className="progress-info">
              <div>
                <h2>Your Progress</h2>

                <p>
                  {completedTasks} of {totalTasks} tasks completed
                </p>
              </div>

              <span className="progress-percent">
                {progress}%
              </span>
            </div>

            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Task completion progress"
            >
              <div
                className="progress-fill"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
          </section>
            </>
          )}

          {/* Tasks */}
          {(activePage === "Overview" || activePage === "My Tasks" || activePage === "Calendar") && (
          <section className={`task-section ${activePage === "Calendar" ? "calendar-page-task-section" : ""}`}>
            <div className="task-section-header">
              <div>
                <h2>{activePage === "Calendar" ? "Monthly Calendar" : "My Tasks"}</h2>

                <p>
                  {activePage === "Calendar" ? "Plan your tasks by date and stay on track." : "Complete your tasks and track your progress."}
                </p>
              </div>

            </div>

            {activePage === "Calendar" && (
              <section className="monthly-calendar-panel" aria-label="Monthly task calendar">
                <div className="monthly-calendar-toolbar">
                  <div className="monthly-calendar-title">
                    <p>YOUR SCHEDULE</p>
                    <h3>{calendarMonthLabel}</h3>
                  </div>
                  <div className="monthly-calendar-controls">
                    <button type="button" className="calendar-today-button" onClick={goToCalendarToday}>Today</button>
                    <button type="button" className="calendar-arrow-button" onClick={() => changeCalendarMonth(-1)} aria-label="Previous month"><ChevronLeft size={19} /></button>
                    <button type="button" className="calendar-arrow-button" onClick={() => changeCalendarMonth(1)} aria-label="Next month"><ChevronRight size={19} /></button>
                  </div>
                </div>

                <div className="monthly-calendar-grid" role="grid" aria-label={calendarMonthLabel}>
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((weekday) => (
                    <div className="monthly-calendar-weekday" role="columnheader" key={weekday}>{weekday}</div>
                  ))}
                  {calendarCells.map((date, index) => {
                    if (!date) return <div className="monthly-calendar-empty" key={`blank-${index}`} role="gridcell" />;
                    const dateKey = getLocalDateString(date);
                    const dateTasks = taskItems.filter((task) => task.dueDate === dateKey);
                    const isToday = dateKey === todayDate;
                    const isSelected = dateKey === selectedCalendarDate;
                    return (
                      <button
                        type="button"
                        role="gridcell"
                        key={dateKey}
                        className={`monthly-calendar-date ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`}
                        onClick={() => setSelectedCalendarDate(dateKey)}
                        aria-pressed={isSelected}
                        aria-label={`${date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}, ${dateTasks.length} task${dateTasks.length === 1 ? "" : "s"}`}
                      >
                        <span className="monthly-calendar-date-number">{date.getDate()}</span>
                        {dateTasks.length > 0 && (
                          <span className="monthly-calendar-task-count">{dateTasks.length} task{dateTasks.length === 1 ? "" : "s"}</span>
                        )}
                        {dateTasks.length > 0 && <span className="monthly-calendar-dot" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>

                <div className="calendar-selected-date-panel">
                  <div className="calendar-selected-date-heading">
                    <div>
                      <p>SELECTED DATE</p>
                      <h3>{new Date(`${selectedCalendarDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
                    </div>
                    <button type="button" className="add-task-button calendar-add-task-button" onClick={openCalendarAddTask}>
                      <Plus size={17} /> Add task
                    </button>
                  </div>
                  {selectedDateTasks.length > 0 ? (
                    <div className="calendar-selected-task-list">
                      {selectedDateTasks.map((task) => (
                        <article className={`calendar-selected-task ${task.completed ? "calendar-selected-task-done" : ""}`} key={task.id}>
                          <button type="button" className="calendar-task-check" onClick={() => toggleTask(task.id)} aria-label={task.completed ? `Mark ${task.title} pending` : `Mark ${task.title} completed`}>
                            {task.completed ? <CheckCheck size={18} /> : <span />}
                          </button>
                          <div className="calendar-selected-task-copy">
                            <strong>{task.title}</strong>
                            {task.description && <p>{task.description}</p>}
                            <small>{task.completed ? "Completed" : "Pending"} · {task.priority || "Medium"} priority</small>
                          </div>
                          <button type="button" className="calendar-task-edit" onClick={() => startEditTask(task)} aria-label={`Edit ${task.title}`} title="Edit task"><Pencil size={16} /></button>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="calendar-selected-empty">
                      <CalendarDays size={25} />
                      <p>No tasks scheduled for this date.</p>
                      <span>Use “Add task” to plan something here.</span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {activePage !== "Calendar" && (
              <>
            {/* Task filters */}
            <div className="task-filters">
              {["All", "Pending", "Completed"].map((filter) => (
                <button
                  key={filter}
                  className={`filter-button ${
                    taskFilter === filter ? "filter-active" : ""
                  }`}
                  onClick={() => setTaskFilter(filter)}
                >
                  {filter}
                </button>
              ))}
            </div>

            {/* Drag-and-drop sorting hint */}
            <p className="task-sort-hint">Drag task cards using the grip icon to change their order. Your order is saved automatically.</p>

            {/* Task cards */}
            <div className="task-grid">
              {filteredTasks.map((task) => (
                <article
                  className={`task-card ${
                    task.completed ? "task-completed" : ""
                  } ${draggingTaskId === task.id ? "task-card-dragging" : ""}`}
                  key={task.id}
                  draggable
                  onDragStart={(event) => handleTaskDragStart(event, task.id)}
                  onDragOver={handleTaskDragOver}
                  onDrop={(event) => handleTaskDrop(event, task.id)}
                  onDragEnd={() => setDraggingTaskId(null)}
                  title="Drag this task card to change its order"
                >
                  <>
                    <div className="task-card-top">
                      <div className="task-card-leading">
                        <span className="task-drag-handle" title="Drag to reorder" aria-hidden="true">
                          <GripVertical size={18} />
                        </span>
                        <label className="task-checkbox">
  <input
    type="checkbox"
    checked={task.completed}
    onChange={() => toggleTask(task.id)}
    aria-label={`Mark "${task.title}" as ${
      task.completed ? "pending" : "completed"
    }`}
  />

  <span className="custom-checkbox"></span>
</label>
                      </div>

                      <span
                        className={`task-status ${
                          task.completed ? "status-completed" : ""
                        }`}
                      >
                        {task.completed ? "Completed" : "Pending"}
                      </span>
                    </div>

                    <h3>{task.title}</h3>

                    <p className="task-description">{task.description}</p>

                    {/* Show small file/comment counts without changing the task card layout. */}
                    {((task.attachments || []).length > 0 || (task.comments || []).length > 0) && (
                      <div className="task-extra-counts">
                        {(task.attachments || []).length > 0 && (
                          <span><Paperclip size={14} /> {(task.attachments || []).length} file(s)</span>
                        )}
                        {(task.comments || []).length > 0 && (
                          <span><MessageCircle size={14} /> {(task.comments || []).length} comment(s)</span>
                        )}
                      </div>
                    )}

                    <div className="task-card-footer">
                      <div className="task-date-details">
                        <span className="task-day">{task.day}</span>
                        {task.dueDate && (
                          <span className={`task-due-label ${getDueDateInfo(task.dueDate)?.className || ""}`}>
                            {getDueDateInfo(task.dueDate)?.label}
                          </span>
                        )}
                      </div>

                      <div className="task-actions">
                        <button
                          className="task-action-button edit-button"
                          onClick={() => startEditTask(task)}
                          aria-label="Open task details"
                          title="Edit task, attach files and add comments"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="task-action-button delete-button"
                          onClick={() => deleteTask(task.id)}
                          aria-label="Delete task"
                          title="Delete task"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </>
                </article>
              ))}
            </div>

            </>
            )}

            {/* Add task popup: keeps the dashboard layout in place. */}
            {showAddTaskForm && (
              <div
                className="edit-modal-overlay"
                onClick={closeAddTaskForm}
              >
                <form
                  className="edit-modal add-task-modal"
                  onSubmit={handleAddTask}
                  onClick={(event) => event.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="add-task-heading"
                >
                  <div className="edit-modal-header">
                    <div>
                      <p className="edit-modal-eyebrow">TASK PLANNER</p>
                      <h2 id="add-task-heading">Create a new task</h2>
                    </div>
                    <button
                      type="button"
                      className="edit-modal-close"
                      onClick={closeAddTaskForm}
                      aria-label="Close add task popup"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="form-group">
                    <label htmlFor="taskTitle">Task title</label>
                    <input
                      id="taskTitle"
                      type="text"
                      placeholder="Enter task title"
                      value={newTaskTitle}
                      onChange={(event) => setNewTaskTitle(event.target.value)}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="taskDescription">Description</label>
                    <textarea
                      id="taskDescription"
                      placeholder="Enter task description"
                      value={newTaskDescription}
                      onChange={(event) => setNewTaskDescription(event.target.value)}
                      rows="3"
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="taskDay">Task day</label>
                    <select
                      id="taskDay"
                      value={newTaskDay}
                      onChange={(event) => setNewTaskDay(event.target.value)}
                    >
                      <option value="Today">Today</option>
                      <option value="Tomorrow">Tomorrow</option>
                      <option value="This Week">This Week</option>
                      <option value="Later">Later</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="taskDueDate">Due date (optional)</label>
                    <input
                      id="taskDueDate"
                      type="date"
                      min={getLocalDateString()}
                      value={newTaskDueDate}
                      onChange={(event) => setNewTaskDueDate(event.target.value)}
                    />
                    <small className="due-date-help">Set a date to receive a reminder when the task is due.</small>
                  </div>

                  <div className="form-group">
                    <label htmlFor="taskPriority">Priority</label>
                    <select
                      id="taskPriority"
                      value={newTaskPriority}
                      onChange={(event) => setNewTaskPriority(event.target.value)}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </div>

                  <div className="edit-modal-actions">
                    <button
                      type="button"
                      className="modal-cancel-button"
                      onClick={closeAddTaskForm}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="modal-save-button">
                      <Plus size={17} /> Add task
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Edit task popup */}
            {editingTaskId !== null && (
              <div
                className="edit-modal-overlay"
                onClick={cancelEditTask}
              >
                <form
                  className="edit-modal"
                  onSubmit={saveEditTask}
                  onClick={(event) => event.stopPropagation()}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="edit-task-heading"
                >
                  <div className="edit-modal-header">
                    <div>
                      <p className="edit-modal-eyebrow">TASK DETAILS</p>
                      <h2 id="edit-task-heading">Edit task</h2>
                    </div>

                    <button
                      type="button"
                      className="edit-modal-close"
                      onClick={cancelEditTask}
                      aria-label="Close edit popup"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="form-group">
                    <label htmlFor="editTaskTitle">Task title</label>
                    <input
                      id="editTaskTitle"
                      type="text"
                      value={editTitle}
                      onChange={(event) => setEditTitle(event.target.value)}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="editTaskDescription">Description</label>
                    <textarea
                      id="editTaskDescription"
                      value={editDescription}
                      onChange={(event) => setEditDescription(event.target.value)}
                      rows="4"
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="editTaskDay">Task day</label>
                    <select
                      id="editTaskDay"
                      value={editDay}
                      onChange={(event) => setEditDay(event.target.value)}
                    >
                      <option value="Today">Today</option>
                      <option value="Tomorrow">Tomorrow</option>
                      <option value="This Week">This Week</option>
                      <option value="Later">Later</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="editTaskDueDate">Due date (optional)</label>
                    <input
                      id="editTaskDueDate"
                      type="date"
                      value={editTaskDueDate}
                      onChange={(event) => setEditTaskDueDate(event.target.value)}
                    />
                    <small className="due-date-help">Change or remove the due date for this task.</small>
                  </div>

                  <div className="form-group">
                    <label htmlFor="editTaskPriority">Priority</label>
                    <select
                      id="editTaskPriority"
                      value={editPriority}
                      onChange={(event) => setEditPriority(event.target.value)}
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                    </select>
                  </div>

                  {/* Attachments section: choose a file, then download or remove it. */}
                  <section className="task-detail-section">
                    <div className="task-detail-section-heading">
                      <h3><Paperclip size={17} /> Attach files</h3>
                      <span>{(taskItems.find((task) => task.id === editingTaskId)?.attachments || []).length}</span>
                    </div>
                    <label className="task-file-picker">
                      <Paperclip size={17} />
                      <span>{isSavingFiles ? "Saving files..." : "Choose files (max 10 MB each)"}</span>
                      <input
                        type="file"
                        multiple
                        disabled={isSavingFiles}
                        onChange={handleTaskFiles}
                      />
                    </label>
                    <div className="task-attachment-list">
                      {(taskItems.find((task) => task.id === editingTaskId)?.attachments || []).map((attachment) => (
                        <div className="task-attachment-item" key={attachment.id}>
                          <FileText size={17} />
                          <div className="task-attachment-info">
                            <span className="task-attachment-name" title={attachment.name}>{attachment.name}</span>
                            <small>{formatFileSize(attachment.size)}</small>
                          </div>
                          <button type="button" onClick={() => openTaskAttachment(attachment)} title="Open / view file" aria-label={`Open ${attachment.name}`}>
                            <Eye size={16} />
                          </button>
                          <button type="button" onClick={() => downloadTaskAttachment(attachment)} title="Download file" aria-label={`Download ${attachment.name}`}>
                            <Download size={16} />
                          </button>
                          <button type="button" onClick={() => deleteTaskAttachment(attachment)} title="Remove file" aria-label={`Remove ${attachment.name}`}>
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                      {(taskItems.find((task) => task.id === editingTaskId)?.attachments || []).length === 0 && (
                        <p className="task-detail-empty">No files attached yet.</p>
                      )}
                    </div>
                  </section>

                  {/* Comments section: comments are saved with this task in localStorage. */}
                  <section className="task-detail-section task-comments-section">
                    <div className="task-detail-section-heading">
                      <h3><MessageCircle size={17} /> Comments</h3>
                      <span>{(taskItems.find((task) => task.id === editingTaskId)?.comments || []).length}</span>
                    </div>
                    <div className="task-comment-list">
                      {(taskItems.find((task) => task.id === editingTaskId)?.comments || []).map((comment) => (
                        <article className="task-comment" key={comment.id}>
                          <p>{comment.text}</p>
                          <time>{comment.createdAt ? new Date(comment.createdAt).toLocaleString() : "Just now"}</time>
                        </article>
                      ))}
                      {(taskItems.find((task) => task.id === editingTaskId)?.comments || []).length === 0 && (
                        <p className="task-detail-empty">No comments yet. Add your first comment below.</p>
                      )}
                    </div>
                    <div className="task-comment-form">
                      <textarea
                        value={commentText}
                        onChange={(event) => setCommentText(event.target.value)}
                        placeholder="Write a comment..."
                        rows="2"
                        maxLength="1000"
                      />
                      <button type="button" onClick={addTaskComment} disabled={!commentText.trim()} aria-label="Add comment">
                        <Send size={16} /> Add comment
                      </button>
                    </div>
                  </section>

                  <div className="edit-modal-actions">
                    <button
                      type="button"
                      className="modal-cancel-button"
                      onClick={cancelEditTask}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="modal-save-button">
                      <Save size={17} />
                      Save changes
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Empty result */}
            {filteredTasks.length === 0 && (
              <div className="empty-state">
                <Search size={30} />

                <h3>No tasks found</h3>

                <p>
                  Try searching with a different task name.
                </p>
              </div>
            )}
          </section>
          )}

          {activePage === "Notifications" && (
            <section className="page-panel notifications-page">
              <div className="page-panel-heading">
                <h2>Notifications</h2>
                <p>Here is a quick summary of your task activity.</p>
              </div>
              <div className="notification-summary-grid">
                <article className="notification-summary-card">
                  <span className="notification-summary-number">{pendingNotificationTasks.length}</span>
                  <h3>Pending tasks</h3>
                  <p>Tasks that still need your attention.</p>
                </article>
                <article className="notification-summary-card">
                  <span className="notification-summary-number">{completedTasks}</span>
                  <h3>Completed tasks</h3>
                  <p>Tasks you have already finished.</p>
                </article>
              </div>
              <section className="due-date-overview" aria-labelledby="due-date-overview-heading">
                <h3 id="due-date-overview-heading">Due date overview</h3>
                <div className="due-date-overview-grid">
                  <div className="due-date-overview-item overdue-overview"><strong>{overdueTasks.length}</strong><span>Overdue</span></div>
                  <div className="due-date-overview-item today-overview"><strong>{dueTodayTasks.length}</strong><span>Due today</span></div>
                  <div className="due-date-overview-item upcoming-overview"><strong>{upcomingDueTasks.length}</strong><span>Upcoming</span></div>
                </div>
              </section>
              <div className="notification-list">
                {visibleNotificationTasks.length > 0 ? (
                  visibleNotificationTasks.map((task) => (
                    <article className="notification-row" key={task.id}>
                      <Bell size={18} />
                      <div className="notification-row-content">
                        <strong>{task.title}</strong>
                        <p>Planned for {task.day} · {task.priority || "Medium"} priority{task.dueDate ? ` · ${getDueDateInfo(task.dueDate)?.label}` : ""}</p>
                      </div>
                      <span className="notification-pending-label">Pending</span>
                      <button
                        type="button"
                        className="notification-complete-button"
                        onClick={() => toggleTask(task.id)}
                        aria-label={`Mark ${task.title} as completed`}
                      >
                        Mark complete
                      </button>
                    </article>
                  ))
                ) : pendingNotificationTasks.length === 0 ? (
                  <p className="page-empty-text">You have no pending tasks. Great work!</p>
                ) : (
                  <p className="page-empty-text">No pending tasks match your search.</p>
                )}
              </div>
            </section>
          )}

          {activePage === "Settings" && (
            <section className="page-panel settings-page">
              <div className="page-panel-heading">
                <h2>Settings</h2>
                <p>Manage your TaskFlow workspace preferences.</p>
              </div>
              <div className="settings-row">
                <div><h3>Theme</h3><p>Choose a light or night appearance for your workspace.</p></div>
                <button type="button" className="settings-action-button" onClick={toggleTheme}>
                  Switch to {theme === "light" ? "Night" : "Light"} mode
                </button>
              </div>
              <div className="settings-row reminder-settings-row">
                <div>
                  <h3>Due-date reminders</h3>
                  <p>Allow browser notifications for tasks due today or overdue while TaskFlow is open.</p>
                  <span className={`reminder-permission-status permission-${notificationPermission}`}>
                    {notificationPermission === "granted" ? "Browser notifications enabled" :
                      notificationPermission === "denied" ? "Blocked in browser settings" :
                      notificationPermission === "unsupported" ? "Notifications not supported in this browser" : "Permission not enabled"}
                  </span>
                </div>
                <button
                  type="button"
                  className="settings-action-button"
                  onClick={enableDueDateReminders}
                  disabled={notificationPermission === "granted" || notificationPermission === "unsupported"}
                >
                  {notificationPermission === "granted" ? "Reminders enabled" : notificationPermission === "denied" ? "Check browser settings" : "Enable reminders"}
                </button>
              </div>
              <div className="settings-row">
                <div><h3>Task storage</h3><p>Your tasks, comments and preferences are saved in this browser.</p></div>
                <span className="settings-status">Saved locally</span>
              </div>
            </section>
          )}


        </div>
      </main>
    </div>
  );
}

export default App;
