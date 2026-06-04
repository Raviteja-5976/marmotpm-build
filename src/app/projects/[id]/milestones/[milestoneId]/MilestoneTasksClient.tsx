/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
  LayoutDashboard, Settings, ChevronRight, FolderGit2, 
  Bell, Activity, Plus, Trash2, Edit, 
  X, Loader2, Sparkles, Info, ChevronDown, CheckSquare, 
  ArrowLeft, ArrowRight, CheckSquare2, Layers
} from "lucide-react";
import SidebarUser from "@/components/SidebarUser";
import { createTaskAction, createSubtaskAction, updateTaskAction, deleteTaskAction } from "@/app/actions/tasks";
import { parseDescription } from "@/lib/description-helper";
import { generateCompletionSuggestionsAction } from "@/app/actions/planner";

interface Project {
  id: string;
  name: string;
  description: string | null;
  created_by: string | null;
  status: string | null;
  type: string | null;
  purpose: string | null;
  is_public: boolean | null;
  github_repo_url: string | null;
  created_at: string | null;
}

interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "done" | "blocked";
  priority: "low" | "medium" | "high";
  deadline: string | null;
  created_at: string | null;
}

interface Task {
  id: string;
  project_id: string;
  parent_task_id: string | null;
  title: string;
  description: string | null;
  assigned_to: string | null;
  status: "todo" | "in_progress" | "done" | "blocked";
  priority: "low" | "medium" | "high";
  deadline: string | null;
  estimated_hours: number | null;
  position: number | null;
  type: "milestone" | "task" | "subtask";
  created_at: string | null;
  media?: any;
}

interface ActivityLog {
  id: string;
  change_summary: string;
  created_at: string;
  changed_by: string;
}

interface Member {
  id: string;
  name: string;
  email: string;
}

interface ClientProps {
  project: Project;
  milestone: Milestone;
  initialTasks: Task[];
  initialSubtasks: Task[];
  activities: ActivityLog[];
  displayName: string;
  isFreeTier: boolean;
  members: Member[];
}

export default function MilestoneTasksClient({
  project,
  milestone,
  initialTasks,
  initialSubtasks,
  activities,
  displayName,
  isFreeTier,
  members
}: ClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Sidebar / Drawers States
  const [showActivity, setShowActivity] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  
  // Right Sidebar Selected Task / Subtask States
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [activeSubtask, setActiveSubtask] = useState<Task | null>(null);

  // AI Helper States
  const [showAiHelper, setShowAiHelper] = useState(false);
  const [aiQuery, setAiQuery] = useState("");
  const [aiTextInput, setAiTextInput] = useState("");
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState("");

  // Modals States
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [showAddSubtaskModal, setShowAddSubtaskModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Form State
  const [title, setTitle] = useState("");
  const [descriptionPoints, setDescriptionPoints] = useState<string[]>([""]);

  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [status, setStatus] = useState<"todo" | "in_progress" | "done" | "blocked">("todo");
  const [deadline, setDeadline] = useState("");
  const [assignedTo, setAssignedTo] = useState("");

  // Media upload state
  const [mediaFiles, setMediaFiles] = useState<FileList | null>(null);
  const [existingMedia, setExistingMedia] = useState<string[]>([]);
  const [newMediaFiles, setNewMediaFiles] = useState<FileList | null>(null);

  // Helper to select and initialize task details for inline editing
  const selectTask = (task: Task) => {
    setActiveTask(task);
    setActiveSubtask(null);
    setTitle(task.title);
    
    // Parse description into points array
    const points = parseDescription(task.description);
    setDescriptionPoints(points.length > 0 ? points : [""]);
    
    setPriority(task.priority);
    setStatus(task.status);
    setDeadline(task.deadline ? new Date(task.deadline).toISOString().split("T")[0] : "");
    setAssignedTo(task.assigned_to || "");

    const tMedia = task.media && typeof task.media === "object" && task.media[task.id]
      ? task.media[task.id]
      : [];
    setExistingMedia(Array.isArray(tMedia) ? tMedia : []);
    setNewMediaFiles(null);
    setErrorMsg("");

    // Reset AI helper states
    setShowAiHelper(false);
    setAiQuery("");
    setAiTextInput("");
    setAiSuggestions([]);
    setAiError("");
  };

  // Helper to select and initialize subtask details for inline editing
  const selectSubtask = (st: Task) => {
    setActiveSubtask(st);
    setTitle(st.title);
    
    // Parse description into points array
    const points = parseDescription(st.description);
    setDescriptionPoints(points.length > 0 ? points : [""]);
    
    setPriority(st.priority);
    setStatus(st.status);
    setDeadline(st.deadline ? new Date(st.deadline).toISOString().split("T")[0] : "");
    setAssignedTo(st.assigned_to || "");

    const tMedia = st.media && typeof st.media === "object" && st.media[st.id]
      ? st.media[st.id]
      : [];
    setExistingMedia(Array.isArray(tMedia) ? tMedia : []);
    setNewMediaFiles(null);
    setErrorMsg("");

    // Reset AI helper states
    setShowAiHelper(false);
    setAiQuery("");
    setAiTextInput("");
    setAiSuggestions([]);
    setAiError("");
  };

  // Notifications State (Mock notifications)
  const [notifications, setNotifications] = useState([
    { id: 1, text: `Milestone "${milestone.title}" tasks page is active.`, read: false, time: "Just now" },
    { id: 2, text: `Loaded ${initialTasks.length} tasks and ${initialSubtasks.length} subtasks.`, read: true, time: "5 mins ago" },
  ]);


  // Description point editing helpers
  const handleUpdatePoint = (index: number, val: string) => {
    setDescriptionPoints(prev => {
      const copy = [...prev];
      copy[index] = val;
      return copy;
    });
  };

  const handleDeletePoint = (index: number) => {
    setDescriptionPoints(prev => {
      if (prev.length <= 1) {
        return [""]; // Keep at least one empty point
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleAddPoint = () => {
    setDescriptionPoints(prev => [...prev, ""]);
  };

  // AI Suggestions Generation trigger
  const handleGenerateAiSuggestions = async (queryText: string) => {
    const item = activeSubtask || activeTask;
    if (!item) return;

    setIsGeneratingAi(true);
    setAiError("");

    try {
      const res = await generateCompletionSuggestionsAction(
        project.id,
        item.id,
        activeSubtask ? "subtask" : "task",
        queryText
      );

      if (res.error) {
        setAiError(res.error);
      } else if (res.suggestions) {
        setAiSuggestions(res.suggestions);
      }
    } catch (err) {
      console.error(err);
      setAiError("Failed to generate completion suggestions. Please try again.");
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Open modals helper
  const openAddTaskModal = () => {
    setTitle("");
    setDescriptionPoints([""]);

    setPriority("medium");
    setStatus("todo");
    setDeadline("");
    setAssignedTo("");
    setMediaFiles(null);
    setErrorMsg("");
    setShowAddTaskModal(true);
  };

  const openAddSubtaskModal = () => {
    setTitle("");
    setDescriptionPoints([""]);

    setPriority("medium");
    setStatus("todo");
    setDeadline("");
    setAssignedTo("");
    setMediaFiles(null);
    setErrorMsg("");
    setShowAddSubtaskModal(true);
  };

  const openEditTaskModal = (task: Task) => {
    if (task.type === "subtask") {
      selectSubtask(task);
    } else {
      selectTask(task);
    }
  };

  // Submit Task Creation
  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg("Task title is required");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    const description = descriptionPoints.filter(p => p.trim() !== "").join("\n");

    const formData = new FormData();
    formData.append("projectId", project.id);
    formData.append("milestoneId", milestone.id);
    formData.append("title", title);
    formData.append("description", description);
    formData.append("priority", priority);
    formData.append("status", status);
    formData.append("deadline", deadline);
    formData.append("assignedTo", assignedTo);

    if (mediaFiles) {
      for (let i = 0; i < mediaFiles.length; i++) {
        formData.append("mediaFiles", mediaFiles[i]);
      }
    }

    const res = await createTaskAction(formData);
    setIsSubmitting(false);

    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setShowAddTaskModal(false);
      setNotifications(prev => [
        { id: Date.now(), text: `Task "${title}" created successfully.`, read: false, time: "Just now" },
        ...prev
      ]);
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Submit Subtask Creation
  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    if (!title.trim()) {
      setErrorMsg("Subtask title is required");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    const description = descriptionPoints.filter(p => p.trim() !== "").join("\n");

    const formData = new FormData();
    formData.append("projectId", project.id);
    formData.append("milestoneId", milestone.id);
    formData.append("taskId", activeTask.id);
    formData.append("title", title);
    formData.append("description", description);
    formData.append("priority", priority);
    formData.append("status", status);
    formData.append("deadline", deadline);
    formData.append("assignedTo", assignedTo);

    if (mediaFiles) {
      for (let i = 0; i < mediaFiles.length; i++) {
        formData.append("mediaFiles", mediaFiles[i]);
      }
    }

    const res = await createSubtaskAction(formData);
    setIsSubmitting(false);

    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setShowAddSubtaskModal(false);
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Submit Task/Subtask Update
  const handleUpdateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = activeSubtask || activeTask;
    if (!item) return;
    if (!title.trim()) {
      setErrorMsg("Title is required");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    const description = descriptionPoints.filter(p => p.trim() !== "").join("\n");

    const formData = new FormData();
    formData.append("taskId", item.id);
    formData.append("projectId", project.id);
    formData.append("milestoneId", milestone.id);
    formData.append("title", title);
    formData.append("description", description);
    formData.append("priority", priority);
    formData.append("status", status);
    formData.append("deadline", deadline);
    formData.append("assignedTo", assignedTo);
    formData.append("existingMedia", JSON.stringify(existingMedia));

    if (newMediaFiles) {
      for (let i = 0; i < newMediaFiles.length; i++) {
        formData.append("mediaFiles", newMediaFiles[i]);
      }
    }

    const res = await updateTaskAction(formData);
    setIsSubmitting(false);

    if (res.error) {
      setErrorMsg(res.error);
    } else {
      const updated = res.task as Task;
      if (activeSubtask && activeSubtask.id === updated.id) {
        setActiveSubtask(updated);
      } else if (activeTask && activeTask.id === updated.id) {
        setActiveTask(updated);
      }
      setNewMediaFiles(null);
      setNotifications(prev => [
        { id: Date.now(), text: `"${title}" saved successfully.`, read: false, time: "Just now" },
        ...prev
      ]);
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Handle Task/Subtask Deletion
  const handleDeleteTask = async (taskId: string) => {
    if (!confirm("Are you sure you want to delete this task? Any subtasks will also be deleted.")) return;

    const res = await deleteTaskAction(taskId, project.id, milestone.id);
    if (res.error) {
      alert(res.error);
    } else {
      if (activeTask?.id === taskId) {
        setActiveTask(null);
        setActiveSubtask(null);
      } else if (activeSubtask?.id === taskId) {
        setActiveSubtask(null);
      }
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Switch Tasks using Arrows (Carousel logic from Wireframe 2)
  const handleCycleTask = (direction: "prev" | "next") => {
    if (!activeTask) return;
    if (initialTasks.length <= 1) return;

    const currentIndex = initialTasks.findIndex(t => t.id === activeTask.id);
    if (currentIndex === -1) return;
    let nextIndex = 0;

    if (direction === "next") {
      nextIndex = (currentIndex + 1) % initialTasks.length;
    } else {
      nextIndex = (currentIndex - 1 + initialTasks.length) % initialTasks.length;
    }

    const nextTask = initialTasks[nextIndex];

    if (activeSubtask) {
      // Find subtasks of the next task
      const nextSubtasks = initialSubtasks.filter(st => st.parent_task_id === nextTask.id);
      if (nextSubtasks.length > 0) {
        // Switch to the first subtask of the next task
        setActiveTask(nextTask);
        selectSubtask(nextSubtasks[0]);
      } else {
        // Fall back to showing the main task view since there are no subtasks
        selectTask(nextTask);
      }
    } else {
      selectTask(nextTask);
    }
  };

  // Calculate task-specific progress based on subtasks completed
  const calculateTaskProgress = (task: Task) => {
    const taskSubtasks = initialSubtasks.filter(st => st.parent_task_id === task.id);
    if (taskSubtasks.length === 0) {
      if (task.status === "done") return 100;
      if (task.status === "in_progress") return 50;
      return 0;
    }
    const completed = taskSubtasks.filter(st => st.status === "done");
    return Math.round((completed.length / taskSubtasks.length) * 100);
  };

  // Calculate overall milestone completion (percentage of completed tasks)
  const calculateMilestoneCompletion = () => {
    if (initialTasks.length === 0) return 0;
    const completed = initialTasks.filter(t => t.status === "done");
    return Math.round((completed.length / initialTasks.length) * 100);
  };

  const milestoneProgress = calculateMilestoneCompletion();

  const getMemberName = (id: string | null) => {
    if (!id) return "Unassigned";
    const member = members.find(m => m.id === id);
    return member ? member.name : "Unassigned";
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return "No Deadline";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="h-screen bg-background transition-colors duration-500 relative flex overflow-hidden w-full font-sans">
      {/* Grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none z-0"></div>

      {/* Sidebar Layout */}
      <aside className="w-64 border-r border-border bg-card/80 backdrop-blur-md flex flex-col h-screen sticky top-0 z-20 shrink-0 shadow-sm">
        <div className="p-6 flex flex-col flex-1 overflow-y-auto">
          <Link href="/" className="flex items-center gap-2 group mb-6 shrink-0">
            <div className="relative w-8 h-8 overflow-hidden rounded-full border border-marmot-border/50 shadow-sm transition-transform duration-300 group-hover:scale-105">
              <Image 
                src="/logo/marmot-logo.png" 
                alt="MarmotPM Logo" 
                fill
                className="object-cover"
              />
            </div>
            <span className="font-heading font-bold text-xl tracking-tight text-foreground">
              Marmot<span className="text-marmot-orange">PM</span>
            </span>
          </Link>

          {/* Project & Milestone Badges */}
          <div className="mb-6 p-4 rounded-2xl bg-muted/40 border border-border flex flex-col gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider truncate">
              <FolderGit2 className="w-3.5 h-3.5 text-marmot-orange" />
              {project.name}
            </div>
            <h4 className="text-sm font-extrabold text-foreground truncate flex items-center gap-1.5" title={milestone.title}>
              <Layers className="w-4 h-4 text-marmot-teal shrink-0" />
              {milestone.title}
            </h4>
          </div>

          {/* Circular Status Tracker */}
          <div className="mb-6 p-5 rounded-3xl bg-card border border-border flex flex-col items-center justify-center shadow-inner relative group shrink-0">
            <div className="relative w-28 h-28 flex items-center justify-center mb-3">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  className="stroke-muted/40 fill-none"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  className="stroke-marmot-orange transition-all duration-1000 ease-out fill-none"
                  strokeWidth="8"
                  strokeDasharray={`${2 * Math.PI * 40}`}
                  strokeDashoffset={`${2 * Math.PI * 40 * (1 - milestoneProgress / 100)}`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center">
                <span className="text-xl font-heading font-extrabold text-foreground">{milestoneProgress}%</span>
              </div>
            </div>
            <span className="text-sm font-bold text-muted-foreground uppercase tracking-widest text-center">Status</span>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-2 flex-1">
            <Link href={`/projects/${project.id}`} className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-all">
              <ArrowLeft className="w-5 h-5" />
              Project Milestones
            </Link>
            <Link href="/projects" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-all">
              <LayoutDashboard className="w-5 h-5" />
              My Projects
            </Link>
            <Link href="/profile" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-colors">
              <Settings className="w-5 h-5" />
              Profile
            </Link>
            
            {isFreeTier && (
              <Link href="/pricing" className="flex items-center justify-between px-3 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-marmot-orange to-amber-500 rounded-xl transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 mt-2">
                <span className="flex items-center gap-2">Upgrade Pro</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            )}
          </nav>
        </div>

        <div className="p-4 border-t border-border bg-card/90 backdrop-blur-md shrink-0">
          <SidebarUser displayName={displayName} />
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto p-8 md:p-12 z-10 relative">
        <div className="max-w-5xl mx-auto space-y-8">
          
          {/* Breadcrumbs & Header Actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-2 border-b border-border/40">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Link href="/projects" className="hover:text-marmot-orange transition-colors">Projects</Link>
                <ChevronRight className="w-3 h-3" />
                <Link href={`/projects/${project.id}`} className="hover:text-marmot-orange transition-colors truncate max-w-[100px]">{project.name}</Link>
                <ChevronRight className="w-3 h-3" />
                <span className="truncate max-w-[100px]">{milestone.title}</span>
                <ChevronRight className="w-3 h-3" />
                <span className="text-marmot-orange font-bold">Tasks</span>
              </div>
              
              <h1 className="text-3xl md:text-4xl font-heading font-extrabold tracking-tight text-foreground flex items-center gap-3">
                Milestone Tasks
                {isPending && <Loader2 className="w-5 h-5 animate-spin text-marmot-orange" />}
              </h1>
            </div>

            {/* Quick Actions Panel */}
            <div className="flex items-center gap-3 self-end md:self-center shrink-0 relative">
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                className={`p-3 border rounded-xl transition-all relative cursor-pointer ${
                  showNotifications ? "bg-marmot-orange/10 border-marmot-orange/50 text-marmot-orange" : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                {notifications.some(n => !n.read) && (
                  <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-marmot-orange rounded-full animate-ping"></span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowNotifications(false)}></div>
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-14 w-80 bg-card border border-border rounded-2xl shadow-xl p-4 z-40"
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
                        <span className="font-bold text-sm text-foreground">Notifications</span>
                        <button 
                          onClick={() => setNotifications(prev => prev.map(n => ({...n, read: true})))}
                          className="text-xs text-marmot-orange hover:underline font-semibold cursor-pointer"
                        >
                          Mark all read
                        </button>
                      </div>
                      <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin">
                        {notifications.map(n => (
                          <div 
                            key={n.id} 
                            onClick={() => setNotifications(prev => prev.map(item => item.id === n.id ? {...item, read: true} : item))}
                            className={`p-2.5 rounded-xl border transition-all text-xs cursor-pointer ${
                              n.read ? "bg-muted/10 border-transparent text-muted-foreground" : "bg-marmot-orange/5 border-marmot-orange/10 text-foreground font-medium"
                            }`}
                          >
                            <p>{n.text}</p>
                            <span className="text-[10px] text-muted-foreground mt-1 block">{n.time}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>

              <button 
                onClick={() => setShowActivity(true)}
                className="flex items-center gap-2 bg-card border border-border hover:bg-muted/50 text-foreground px-4 py-3 rounded-xl shadow-sm transition-all text-sm font-semibold cursor-pointer shrink-0"
              >
                <Activity className="w-4 h-4 text-marmot-teal" />
                Activity
              </button>

              <button 
                onClick={openAddTaskModal}
                className="flex items-center gap-2 bg-marmot-orange hover:bg-marmot-orange/90 text-white px-4 py-3 rounded-xl shadow-md hover:shadow-lg transition-all text-sm font-bold tracking-wide cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                Add Task
              </button>
            </div>
          </div>

          {/* Description Card (from Wireframe 1) */}
          <div className="bg-card/90 backdrop-blur-md border border-border rounded-3xl p-6 shadow-sm flex flex-col gap-3 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1.5 h-full bg-marmot-teal/70"></div>
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase text-marmot-teal tracking-wider">
              <Info className="w-4.5 h-4.5" />
              Milestone Goal & Scope
            </div>
            <div className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {parseDescription(milestone.description).length > 0 ? (
                <ul className="list-disc pl-5 space-y-1.5">
                  {parseDescription(milestone.description).map((point, index) => (
                    <li key={index} className="text-sm">{point}</li>
                  ))}
                </ul>
              ) : (
                <span className="italic text-muted-foreground/75">No specific goal description set for this milestone.</span>
              )}
            </div>
          </div>

          {/* Tasks Grid */}
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <CheckSquare2 className="w-5 h-5 text-marmot-orange" />
              <h2 className="text-xl font-heading font-extrabold text-foreground uppercase tracking-widest">Tasks</h2>
            </div>

            {initialTasks.length === 0 ? (
              <div className="bg-card/40 backdrop-blur-md border border-border rounded-3xl p-16 shadow-sm flex flex-col items-center justify-center text-center max-w-3xl mx-auto">
                <div className="w-16 h-16 bg-marmot-orange/10 rounded-full flex items-center justify-center mb-6">
                  <CheckSquare2 className="w-8 h-8 text-marmot-orange" />
                </div>
                <h3 className="text-xl font-heading font-extrabold text-foreground mb-2">No tasks created yet</h3>
                <p className="text-muted-foreground max-w-md mb-6 text-sm">
                  Add concrete, assignable tasks under this milestone to start tracking your sprint progression.
                </p>
                <button 
                  onClick={openAddTaskModal}
                  className="flex items-center gap-2 bg-marmot-orange hover:bg-marmot-orange/90 text-white px-5 py-3 rounded-xl shadow-md font-bold transition-all hover:scale-[1.01] cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Create your First Task
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5">
                {initialTasks.map((task) => {
                  const taskSubtasks = initialSubtasks.filter(st => st.parent_task_id === task.id);
                  const progress = calculateTaskProgress(task);

                  return (
                    <div 
                      key={task.id}
                      onClick={() => {
                        selectTask(task);
                      }}
                      className={`group bg-card/85 backdrop-blur-md border rounded-3xl p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col gap-4 relative overflow-hidden cursor-pointer ${
                        activeTask?.id === task.id ? "border-marmot-orange shadow-inner" : "border-border hover:border-marmot-orange/40"
                      }`}
                    >
                      <div className="absolute top-0 left-0 w-1.5 h-full bg-marmot-orange/40 group-hover:bg-marmot-orange transition-colors"></div>
                      
                      {/* Top Header Row: Title on Left, Deadline/Priority/Status on Right (matching Image 1!) */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/40 pb-3">
                        <div className="flex items-center gap-3">
                          <h3 className="text-xl font-heading font-extrabold text-foreground group-hover:text-marmot-orange transition-colors">
                            {task.title}
                          </h3>

                          {/* Quick delete/edit action */}
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                            <button 
                              onClick={() => openEditTaskModal(task)}
                              className="p-1 text-muted-foreground hover:text-foreground rounded-md transition-all"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              onClick={() => handleDeleteTask(task.id)}
                              className="p-1 text-muted-foreground hover:text-destructive rounded-md transition-all"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Aligned Right: Deadline, Priority, Status (matching Image 1!) */}
                        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-foreground/80">
                          <div className="flex items-center gap-1.5 bg-muted/40 border border-border/50 px-2.5 py-1 rounded-xl">
                            <span className="text-muted-foreground">Deadline:</span>
                            <span className="font-bold">{formatDate(task.deadline)}</span>
                          </div>
                          
                          <span className={`px-2.5 py-1 rounded-xl border text-[10px] font-extrabold uppercase tracking-wider ${
                            task.priority === "high" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                            task.priority === "low" ? "bg-blue-500/5 border-blue-500/20 text-blue-500" :
                            "bg-amber-500/5 border-amber-500/20 text-amber-500"
                          }`}>
                            {task.priority}
                          </span>

                          <span className={`px-2.5 py-1 rounded-xl border text-[10px] font-extrabold uppercase tracking-wider ${
                            task.status === "done" ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-500" :
                            task.status === "in_progress" ? "bg-sky-500/5 border-sky-500/20 text-sky-500" :
                            task.status === "blocked" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                            "bg-zinc-500/5 border-zinc-500/20 text-zinc-500"
                          }`}>
                            {task.status === "in_progress" ? "In Progress" : task.status}
                          </span>
                        </div>
                      </div>

                      {/* Main Body Row: Description on Left, Metadata on Right */}
                      <div className="flex flex-col md:flex-row gap-5 items-start">
                        {/* Description Box (Left, 60-70%) */}
                        <div className="flex-1 w-full space-y-2">
                          <div className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                            Description
                          </div>
                          <div className="bg-muted/10 border border-border/80 rounded-2xl p-4 text-sm text-muted-foreground leading-relaxed min-h-[100px] whitespace-pre-wrap">
                            {parseDescription(task.description).length > 0 ? (
                              <ul className="list-disc pl-5 space-y-1.5">
                                {parseDescription(task.description).map((point, index) => (
                                  <li key={index}>{point}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="italic text-muted-foreground/75">No description provided.</span>
                            )}
                          </div>
                        </div>

                        {/* Metadata Box (Right, 30-40%) */}
                        <div className="w-full md:w-72 bg-muted/20 border border-border/60 rounded-2xl p-4 shrink-0 flex flex-col gap-2.5 text-xs font-semibold text-foreground/80 justify-center">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Progress:</span>
                            <span className="font-extrabold text-marmot-orange text-sm">{progress}%</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Assigned To:</span>
                            <span className="font-extrabold text-foreground truncate max-w-[150px]">{getMemberName(task.assigned_to)}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">No. of Subtasks:</span>
                            <span className="font-extrabold text-foreground">{taskSubtasks.length}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ========================================================== */}
      {/* 60%-WIDTH INTERACTIVE SLIDING RIGHT SIDEBAR (Tablet & Desktop only) */}
      {/* ========================================================== */}
      <AnimatePresence>
        {activeTask && (
          <>
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setActiveTask(null);
                setActiveSubtask(null);
              }}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs hidden md:block animate-in fade-in"
            ></motion.div>

            {/* Sidebar Shell */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 220 }}
              className="fixed right-0 top-0 bottom-0 w-full md:w-[60vw] bg-card border-l border-border shadow-2xl z-50 flex flex-col h-screen overflow-hidden relative"
            >
              
              <form onSubmit={handleUpdateTask} className="flex flex-col h-full overflow-hidden relative">
                {/* Header */}
                <div className="flex items-center justify-between p-6 pb-4 border-b border-border shrink-0 bg-card gap-4">
                  <div className="flex flex-col gap-1 min-w-0">
                    {activeSubtask ? (
                      <>
                        <button 
                          type="button"
                          onClick={() => {
                            setActiveSubtask(null);
                            selectTask(activeTask);
                          }}
                          className="flex items-center gap-1 text-xs text-marmot-teal hover:underline font-bold transition-all cursor-pointer bg-transparent border-none p-0"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          Back to Task Details
                        </button>
                        <div className="flex items-center gap-2 mt-1.5">
                          <Layers className="w-5 h-5 text-marmot-teal" />
                          <h3 className="text-xl font-heading font-extrabold text-foreground tracking-tight truncate">
                            Subtask Details
                          </h3>
                        </div>
                        <span className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider block truncate">
                          Parent Task: <span className="text-foreground/90 font-bold lowercase">{activeTask.title}</span>
                        </span>
                      </>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Layers className="w-5 h-5 text-marmot-orange" />
                        <h3 className="text-xl font-heading font-extrabold text-foreground tracking-tight truncate">
                          Task Dashboard
                        </h3>
                      </div>
                    )}
                  </div>

                  {/* AI Button in the same horizontal space between title and controls */}
                  <button
                    type="button"
                    onClick={() => setShowAiHelper(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-marmot-orange hover:bg-marmot-orange/90 text-white font-heading font-extrabold text-xs shadow-sm hover:shadow transition-all hover:scale-105 flex items-center gap-1.5 cursor-pointer border-none shrink-0"
                    title="AI Spec Assistant"
                  >
                    <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    AI
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Arrow controls (cycling only tasks!) */}
                    <div className="flex items-center gap-1 bg-muted/40 p-1.5 rounded-xl border border-border shrink-0 mr-2">
                      <button 
                        type="button"
                        onClick={() => handleCycleTask("prev")}
                        className="p-1.5 hover:bg-card text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
                        title="Previous Task"
                      >
                        <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
                      </button>
                      <button 
                        type="button"
                        onClick={() => handleCycleTask("next")}
                        className="p-1.5 hover:bg-card text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
                        title="Next Task"
                      >
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </button>
                    </div>

                    <button 
                      type="button"
                      onClick={() => handleDeleteTask(activeSubtask ? activeSubtask.id : activeTask.id)}
                      className="p-2 hover:bg-muted text-muted-foreground hover:text-destructive rounded-lg transition-colors cursor-pointer"
                      title={activeSubtask ? "Delete Subtask" : "Delete Task"}
                    >
                      <Trash2 className="w-4.5 h-4.5" />
                    </button>
                    
                    <button 
                      type="button"
                      onClick={() => {
                        setActiveTask(null);
                        setActiveSubtask(null);
                      }}
                      className="p-2 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Main Scrollable Content Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin pb-24 relative">
                  {errorMsg && (
                    <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs font-semibold animate-in slide-in-from-top-2">
                      {errorMsg}
                    </div>
                  )}

                  {/* Title Field */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-widest block">Title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                      placeholder="Title"
                      className="w-full text-xl font-heading font-extrabold text-foreground bg-muted/20 border border-border/80 focus:border-marmot-orange focus:ring-1 focus:ring-marmot-orange rounded-xl px-3.5 py-2.5 outline-none transition-all"
                    />
                  </div>

                  {/* Properties Selectors (Single row layout!) */}
                  <div className="grid grid-cols-3 gap-4 bg-muted/10 border border-border/60 p-4 rounded-2xl">
                    {/* Status select */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider block">Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as any)}
                        className="w-full px-2 py-2 text-xs font-semibold rounded-xl border border-border bg-card text-foreground focus:ring-1 focus:ring-marmot-orange focus:border-marmot-orange outline-none cursor-pointer"
                      >
                        <option value="todo">Todo</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Completed</option>
                        <option value="blocked">Blocked</option>
                      </select>
                    </div>

                    {/* Priority select */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider block">Priority</label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as any)}
                        className="w-full px-2 py-2 text-xs font-semibold rounded-xl border border-border bg-card text-foreground focus:ring-1 focus:ring-marmot-orange focus:border-marmot-orange outline-none cursor-pointer"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </div>

                    {/* Deadline input */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider block">Deadline</label>
                      <input
                        type="date"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                        className="w-full px-2 py-2 text-xs font-semibold rounded-xl border border-border bg-card text-foreground focus:ring-1 focus:ring-marmot-orange focus:border-marmot-orange outline-none cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Assigned To Row layout */}
                  <div className="flex items-center justify-between bg-muted/10 border border-border/60 p-4 rounded-2xl">
                    <span className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider">Assigned To</span>
                    <select
                      value={assignedTo || "unassigned"}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-48 px-3 py-2 text-xs font-semibold rounded-xl border border-border bg-card text-foreground focus:ring-1 focus:ring-marmot-orange focus:border-marmot-orange outline-none cursor-pointer"
                    >
                      <option value="unassigned">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Description Points (Editable Text Inputs) */}
                  <div className="space-y-3">
                    <span className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-widest block">Description Points</span>
                    <div className="space-y-2">
                      {descriptionPoints.map((point, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground font-bold w-4 shrink-0">{index + 1}.</span>
                          <input
                            type="text"
                            value={point}
                            onChange={(e) => handleUpdatePoint(index, e.target.value)}
                            placeholder={`Description Point #${index + 1}`}
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-muted/20 border border-border/80 focus:border-marmot-orange focus:ring-1 focus:ring-marmot-orange outline-none text-sm text-foreground"
                          />
                          <button
                            type="button"
                            onClick={() => handleDeletePoint(index)}
                            className="p-2 text-muted-foreground hover:text-rose-500 rounded-xl transition-all cursor-pointer bg-transparent border-none"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPoint}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-marmot-orange hover:bg-marmot-orange/10 rounded-xl transition-all cursor-pointer mt-1 bg-transparent border-none"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Point
                    </button>
                  </div>

                  {/* Media / Attachments Section */}
                  <div className="space-y-3 pt-4 border-t border-border/60">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-widest animate-fade-in">Media:</span>
                      <label className="flex items-center gap-1.5 px-3 py-1.5 border border-marmot-orange/40 hover:bg-marmot-orange hover:text-white rounded-xl transition-all text-xs font-bold text-marmot-orange cursor-pointer">
                        <Plus className="w-3.5 h-3.5" /> Upload Media
                        <input
                          type="file"
                          multiple
                          onChange={(e) => setNewMediaFiles(e.target.files)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {/* Horizontal w-16 h-16 previews grid */}
                    {(existingMedia.length > 0 || (newMediaFiles && newMediaFiles.length > 0)) ? (
                      <div className="flex flex-wrap gap-3 p-3 border border-border/60 bg-muted/10 rounded-2xl animate-fade-in">
                        {/* Existing Media previews */}
                        {existingMedia.map((url, index) => {
                          const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
                          const name = url.split("/").pop() || `Attachment ${index + 1}`;
                          return (
                            <div key={`existing-${index}`} className="relative group w-16 h-16 rounded-xl overflow-hidden border border-border bg-card shrink-0">
                              {isImg ? (
                                <Image src={url} alt="Media preview" fill className="object-cover" unoptimized />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center text-[10px] font-bold text-muted-foreground p-1 text-center truncate">
                                  <FolderGit2 className="w-5 h-5 text-marmot-orange mb-1 shrink-0" />
                                  <span className="truncate max-w-[50px]">{name.substring(name.indexOf("-") + 1)}</span>
                                </div>
                              )}
                              {/* Hover Delete overlay */}
                              <button
                                type="button"
                                onClick={() => setExistingMedia(prev => prev.filter((_, i) => i !== index))}
                                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer bg-transparent border-none"
                              >
                                <Trash2 className="w-4 h-4 text-rose-500" />
                              </button>
                            </div>
                          );
                        })}

                        {/* New Media previews */}
                        {newMediaFiles && Array.from(newMediaFiles).map((file, index) => {
                          const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(file.name);
                          const tempUrl = isImg ? URL.createObjectURL(file) : null;
                          return (
                            <div key={`new-${index}`} className="relative group w-16 h-16 rounded-xl overflow-hidden border border-marmot-orange bg-card shrink-0">
                              {tempUrl ? (
                                <Image src={tempUrl} alt="New media preview" fill className="object-cover" />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center text-[10px] font-bold text-muted-foreground p-1 text-center truncate">
                                  <FolderGit2 className="w-5 h-5 text-marmot-orange mb-1 shrink-0" />
                                  <span className="truncate max-w-[50px]">{file.name}</span>
                                </div>
                              )}
                              <div className="absolute top-0 right-0 bg-marmot-orange text-white text-[8px] font-extrabold px-1 rounded-bl">NEW</div>
                              {/* Hover X overlay */}
                              <button
                                type="button"
                                onClick={() => {
                                  const dt = new DataTransfer();
                                  for (let i = 0; i < newMediaFiles.length; i++) {
                                    if (i !== index) dt.items.add(newMediaFiles[i]);
                                  }
                                  setNewMediaFiles(dt.files.length > 0 ? dt.files : null);
                                }}
                                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer bg-transparent border-none"
                              >
                                <X className="w-4 h-4 text-white" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-center py-4 text-xs text-muted-foreground italic border border-dashed border-border rounded-2xl bg-muted/5">
                        No attachments uploaded.
                      </div>
                    )}
                  </div>

                  {/* Subtask Listing (Task Dashboard only) */}
                  {!activeSubtask && (
                    <div className="space-y-3 pt-4 border-t border-border/60">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-widest flex items-center gap-1.5">
                          <CheckSquare className="w-4.5 h-4.5 text-marmot-orange" />
                          Subtasks
                        </span>
                        <button
                          type="button"
                          onClick={openAddSubtaskModal}
                          className="flex items-center gap-1.5 px-3 py-1.5 border border-marmot-orange/40 hover:bg-marmot-orange hover:text-white rounded-xl transition-all text-xs font-bold text-marmot-orange cursor-pointer bg-transparent"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Subtask
                        </button>
                      </div>

                      {/* Render naturally without height constraints (scrollable with the parent) */}
                      <div className="space-y-2.5 pr-1">
                        {initialSubtasks.filter(st => st.parent_task_id === activeTask.id).length === 0 ? (
                          <div className="p-6 rounded-2xl bg-muted/10 border border-border/60 text-center space-y-2">
                            <Info className="w-8 h-8 text-muted-foreground/60 mx-auto" />
                            <h5 className="text-sm font-bold text-foreground">No subtasks defined yet</h5>
                            <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                              Subtasks help break down complex steps. Click the button above to add the first subtask for this task.
                            </p>
                          </div>
                        ) : (
                          initialSubtasks
                            .filter(st => st.parent_task_id === activeTask.id)
                            .map((st) => (
                              <div 
                                key={st.id}
                                onClick={() => selectSubtask(st)}
                                className="group p-4 bg-muted/20 border border-border/80 rounded-2xl hover:border-marmot-teal/50 hover:bg-muted/40 transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4"
                              >
                                <div className="space-y-1 min-w-0 flex-1">
                                  <span className="font-bold text-sm text-foreground group-hover:text-marmot-teal transition-colors block truncate">
                                    {st.title}
                                  </span>
                                  <div className="text-xs text-muted-foreground truncate">
                                    {parseDescription(st.description).length > 0 ? (
                                      <span>{parseDescription(st.description)[0]}</span>
                                    ) : (
                                      <span className="italic text-muted-foreground/75">No description provided.</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 shrink-0 text-[10px] font-semibold text-foreground/80">
                                  <span>{formatDate(st.deadline)}</span>
                                  <span className={`px-1.5 py-0.5 rounded border ${
                                    st.priority === "high" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                                    st.priority === "low" ? "bg-blue-500/5 border-blue-500/20 text-blue-500" :
                                    "bg-amber-500/5 border-amber-500/20 text-amber-500"
                                  }`}>
                                    {st.priority}
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded border ${
                                    st.status === "done" ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-500" :
                                    st.status === "in_progress" ? "bg-sky-500/5 border-sky-500/20 text-sky-500" :
                                    st.status === "blocked" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                                    "bg-zinc-500/5 border-zinc-500/20 text-zinc-500"
                                  }`}>
                                    {st.status === "in_progress" ? "In Progress" : st.status}
                                  </span>
                                </div>
                              </div>
                            ))
                        )}
                      </div>
                    </div>
                  )}


                </div>

                {/* Sticky/Static Bottom Actions Pinned Bar */}
                <div className="border-t border-border bg-card/95 backdrop-blur-md px-6 py-4 flex items-center justify-end gap-3 shrink-0 z-40">
                  <button 
                    type="button"
                    onClick={() => {
                      const item = activeSubtask || activeTask;
                      if (item) {
                        if (activeSubtask) {
                          selectSubtask(item);
                        } else {
                          selectTask(item);
                        }
                      }
                    }}
                    className="px-5 py-2.5 rounded-xl border border-border text-xs font-bold hover:bg-muted transition-colors cursor-pointer text-foreground bg-transparent"
                  >
                    Reset Changes
                  </button>
                  <button 
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-marmot-orange hover:bg-marmot-orange/90 text-white font-bold text-xs shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Changes"
                    )}
                  </button>
                </div>

                {/* ========================================================== */}
                {/* AI SPEC ASSISTANT SLIDING DRAWER OVERLAY (covers bottom 70%) */}
                {/* ========================================================== */}
                <AnimatePresence>
                  {showAiHelper && (
                    <>
                      {/* Semi-transparent drawer backdrop */}
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 0.3 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowAiHelper(false)}
                        className="absolute inset-0 bg-slate-950/40 z-45"
                      />
                      {/* Sliding drawer */}
                      <motion.div
                        initial={{ y: "100%" }}
                        animate={{ y: 0 }}
                        exit={{ y: "100%" }}
                        transition={{ type: "spring", damping: 25, stiffness: 200 }}
                        className="absolute bottom-0 left-0 right-0 h-[70%] bg-card border-t border-border rounded-t-3xl shadow-2xl z-50 flex flex-col overflow-hidden"
                      >
                        {/* Drawer Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0 bg-muted/20">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-marmot-orange animate-pulse" />
                            <h4 className="text-sm font-extrabold text-foreground tracking-tight">AI Specification Assistant</h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAiHelper(false)}
                            className="p-1 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer bg-transparent border-none"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Drawer Body */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-thin">
                          {aiError && (
                            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-xs font-semibold">
                              {aiError}
                            </div>
                          )}

                          {/* AI Suggestions Card Grid */}
                          <div className="space-y-2">
                            <span className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-widest block">AI Suggestions</span>
                            {isGeneratingAi ? (
                              <div className="flex flex-col items-center justify-center py-10 gap-2">
                                <Loader2 className="w-6 h-6 animate-spin text-marmot-orange" />
                                <span className="text-xs text-muted-foreground font-semibold">AI Agent is generating specifications...</span>
                              </div>
                            ) : aiSuggestions.length === 0 ? (
                              <div className="text-center py-8 text-xs text-muted-foreground italic border border-dashed border-border rounded-xl">
                                Click &quot;Help Complete Task&quot; or send a query below to get technical specifications.
                              </div>
                            ) : (
                              <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin pr-1">
                                {aiSuggestions.map((suggestion, index) => (
                                  <div key={index} className="flex items-center justify-between gap-3 p-3 bg-muted/15 border border-border/80 rounded-xl text-xs font-semibold text-foreground/80 hover:bg-muted/30 transition-all">
                                    <span className="flex-1 leading-normal">{suggestion}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDescriptionPoints(prev => {
                                          if (prev.length === 1 && prev[0].trim() === "") {
                                            return [suggestion];
                                          }
                                          return [...prev, suggestion];
                                        });
                                      }}
                                      className="px-2 py-1 bg-marmot-orange/10 hover:bg-marmot-orange text-marmot-orange hover:text-white rounded-lg transition-all text-[10px] font-bold shrink-0 cursor-pointer bg-transparent border-none"
                                    >
                                      [Add]
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* User Query Textarea */}
                          <div className="space-y-1.5 pt-2 border-t border-border/50">
                            <label className="text-[10px] font-extrabold uppercase text-muted-foreground tracking-wider block">User Query / Context</label>
                            <textarea
                              value={aiQuery}
                              onChange={(e) => setAiQuery(e.target.value)}
                              placeholder="e.g. Focus on database schemas and relationships..."
                              rows={2}
                              className="w-full px-3 py-2 rounded-xl bg-muted/20 border border-border/80 focus:border-marmot-orange focus:ring-1 focus:ring-marmot-orange outline-none text-xs text-foreground placeholder-muted-foreground/60 leading-relaxed resize-none"
                            />
                          </div>

                          {/* Help Complete Task Button */}
                          <button
                            type="button"
                            disabled={isGeneratingAi}
                            onClick={() => handleGenerateAiSuggestions(aiQuery)}
                            className="w-full py-2.5 bg-marmot-orange hover:bg-marmot-orange/90 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none"
                          >
                            {isGeneratingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                            Help Complete Task
                          </button>
                        </div>

                        {/* Bottom prompt input bar */}
                        <div className="p-3 border-t border-border bg-muted/10 shrink-0 flex items-center gap-2">
                          <input
                            type="text"
                            value={aiTextInput}
                            onChange={(e) => setAiTextInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (aiTextInput.trim()) {
                                  handleGenerateAiSuggestions(aiTextInput);
                                  setAiTextInput("");
                                }
                              }
                            }}
                            placeholder="Type a custom prompt for suggestions..."
                            className="flex-1 px-3.5 py-2 text-xs rounded-xl bg-card border border-border focus:border-marmot-orange focus:ring-1 focus:ring-marmot-orange outline-none text-foreground"
                          />
                          <button
                            type="button"
                            disabled={isGeneratingAi || !aiTextInput.trim()}
                            onClick={() => {
                              handleGenerateAiSuggestions(aiTextInput);
                              setAiTextInput("");
                            }}
                            className="p-2 bg-marmot-orange disabled:opacity-50 text-white rounded-xl shadow-sm hover:shadow-md transition-all flex items-center justify-center shrink-0 cursor-pointer border-none"
                          >
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ========================================================== */}
      {/* 1. SLIDING ACTIVITY TIMELINE DRAWER */}
      {/* ========================================================== */}
      <AnimatePresence>
        {showActivity && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowActivity(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs"
            ></motion.div>
            
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-card border-l border-border shadow-2xl p-6 z-50 flex flex-col"
            >
              <div className="flex items-center justify-between pb-4 border-b border-border mb-6">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-marmot-orange animate-pulse" />
                  <h3 className="text-lg font-heading font-extrabold text-foreground">Project Activity Logs</h3>
                </div>
                <button 
                  onClick={() => setShowActivity(false)}
                  className="p-1.5 hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto scrollbar-thin pr-2 -mr-2 space-y-6">
                {activities.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No activity logs recorded yet.
                  </div>
                ) : (
                  <div className="relative border-l border-border pl-6 ml-3 space-y-6">
                    {activities.map((act) => (
                      <div key={act.id} className="relative group">
                        <div className="absolute -left-[30px] top-1 w-4 h-4 bg-background border-2 border-marmot-orange rounded-full flex items-center justify-center">
                          <div className="w-1.5 h-1.5 bg-marmot-orange rounded-full"></div>
                        </div>

                        <div className="p-3 bg-muted/30 border border-border/80 rounded-xl space-y-1">
                          <p className="text-sm font-semibold text-foreground leading-normal">
                            {act.change_summary}
                          </p>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground font-medium pt-1">
                            <span>By: {displayName}</span>
                            <span>{new Date(act.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} • {new Date(act.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ========================================================== */}
      {/* 2. ADD TASK MODAL */}
      {/* ========================================================== */}
      {showAddTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-lg rounded-3xl p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-250 flex flex-col max-h-[90vh]">
            
            <button 
              onClick={() => setShowAddTaskModal(false)}
              className="absolute right-6 top-6 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="mb-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-marmot-orange/10 text-marmot-orange rounded-lg">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                </div>
                <h2 className="text-2xl font-heading font-extrabold tracking-tight">Create Task</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">Add an actionable task under Milestone: {milestone.title}</p>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs font-semibold animate-in slide-in-from-top-2">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddTask} className="space-y-4 overflow-y-auto pr-1 -mr-1 scrollbar-thin">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Task Title <span className="text-destructive">*</span></label>
                <input 
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Set up auth middleware logic" 
                  className="w-full px-3.5 py-2.5 rounded-xl bg-muted/40 border border-border focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all text-sm placeholder-muted-foreground/60 text-foreground" 
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Description Points</label>
                  <button
                    type="button"
                    onClick={() => setDescriptionPoints([...descriptionPoints, ""])}
                    className="flex items-center gap-1 text-[11px] font-bold text-marmot-orange hover:text-marmot-orange/80 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Point
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                  {descriptionPoints.map((point, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input 
                        type="text"
                        value={point}
                        onChange={(e) => {
                          const newPoints = [...descriptionPoints];
                          newPoints[index] = e.target.value;
                          setDescriptionPoints(newPoints);
                        }}
                        placeholder={`Point #${index + 1}`}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-muted/40 border border-border focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all text-sm text-foreground"
                      />
                      {descriptionPoints.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const newPoints = descriptionPoints.filter((_, idx) => idx !== index);
                            setDescriptionPoints(newPoints);
                          }}
                          className="p-2 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition-all cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Priority</label>
                  <div className="relative">
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Status</label>
                  <div className="relative">
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as "todo" | "in_progress" | "done" | "blocked")}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="todo">Todo</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Completed</option>
                      <option value="blocked">Blocked</option>
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Deadline Date</label>
                  <input 
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-muted/40 border border-border text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none text-foreground appearance-none" 
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Assigned To</label>
                  <div className="relative">
                    <select
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="unassigned">Unassigned</option>
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Media File Upload Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Upload Media (Images, Documents, PDFs)</label>
                <input 
                  type="file"
                  multiple
                  onChange={(e) => setMediaFiles(e.target.files)}
                  className="w-full text-sm text-muted-foreground file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-marmot-orange file:text-white hover:file:bg-marmot-orange/90 file:cursor-pointer border border-border bg-muted/20 p-2 rounded-xl focus:outline-none cursor-pointer" 
                />
              </div>

              <div className="pt-6 border-t border-border flex items-center justify-end gap-3 mt-4">
                <button 
                  type="button"
                  onClick={() => setShowAddTaskModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-border text-sm font-semibold hover:bg-muted transition-colors cursor-pointer text-foreground"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-marmot-orange hover:bg-marmot-orange/90 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Task"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* 3. ADD SUBTASK MODAL */}
      {/* ========================================================== */}
      {showAddSubtaskModal && activeTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-lg rounded-3xl p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-250 flex flex-col max-h-[90vh]">
            
            <button 
              onClick={() => setShowAddSubtaskModal(false)}
              className="absolute right-6 top-6 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="mb-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-marmot-teal/10 text-marmot-teal rounded-lg">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                </div>
                <h2 className="text-2xl font-heading font-extrabold tracking-tight">Add Subtask</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">Add sub-item under Task: <span className="font-bold text-foreground">{activeTask.title}</span></p>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs font-semibold animate-in slide-in-from-top-2">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddSubtask} className="space-y-4 overflow-y-auto pr-1 -mr-1 scrollbar-thin">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Subtask Title <span className="text-destructive">*</span></label>
                <input 
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Write unit tests for router middleware" 
                  className="w-full px-3.5 py-2.5 rounded-xl bg-muted/40 border border-border focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all text-sm placeholder-muted-foreground/60 text-foreground" 
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Description Points</label>
                  <button
                    type="button"
                    onClick={() => setDescriptionPoints([...descriptionPoints, ""])}
                    className="flex items-center gap-1 text-[11px] font-bold text-marmot-orange hover:text-marmot-orange/80 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Point
                  </button>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                  {descriptionPoints.map((point, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input 
                        type="text"
                        value={point}
                        onChange={(e) => {
                          const newPoints = [...descriptionPoints];
                          newPoints[index] = e.target.value;
                          setDescriptionPoints(newPoints);
                        }}
                        placeholder={`Point #${index + 1}`}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-muted/40 border border-border focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all text-sm text-foreground"
                      />
                      {descriptionPoints.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const newPoints = descriptionPoints.filter((_, idx) => idx !== index);
                            setDescriptionPoints(newPoints);
                          }}
                          className="p-2 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition-all cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Priority</label>
                  <div className="relative">
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Status</label>
                  <div className="relative">
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as "todo" | "in_progress" | "done" | "blocked")}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="todo">Todo</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Completed</option>
                      <option value="blocked">Blocked</option>
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Deadline Date</label>
                  <input 
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-muted/40 border border-border text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none text-foreground appearance-none" 
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Assigned To</label>
                  <div className="relative">
                    <select
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="unassigned">Unassigned</option>
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Media File Upload Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Upload Media (Images, Documents, PDFs)</label>
                <input 
                  type="file"
                  multiple
                  onChange={(e) => setMediaFiles(e.target.files)}
                  className="w-full text-sm text-muted-foreground file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-marmot-orange file:text-white hover:file:bg-marmot-orange/90 file:cursor-pointer border border-border bg-muted/20 p-2 rounded-xl focus:outline-none cursor-pointer" 
                />
              </div>

              <div className="pt-6 border-t border-border flex items-center justify-end gap-3 mt-4">
                <button 
                  type="button"
                  onClick={() => setShowAddSubtaskModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-border text-sm font-semibold hover:bg-muted transition-colors cursor-pointer text-foreground"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-marmot-orange hover:bg-marmot-orange/90 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Add Subtask"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
