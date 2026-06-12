/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
  LayoutDashboard, Compass, Settings, ChevronRight, FolderGit2, 
  Bell, Activity, Plus, Calendar, Clock, AlertCircle, Trash2, Edit, 
  ArrowUpRight, X, Loader2, Sparkles, Network, ChevronDown, 
  CheckSquare, ShieldCheck, Bot, Send
} from "lucide-react";
import SidebarUser from "@/components/SidebarUser";
import { createMilestoneAction, updateMilestoneAction, deleteMilestoneAction } from "@/app/actions/milestones";
import { generateDesignTasksAction, generateRemainingDesignTasksAction, verifyDesignPhaseAction } from "@/app/actions/planner";
import { parseDescription } from "@/lib/description-helper";
import AiSpecAssistant from "@/components/AiSpecAssistant";
import { runProjectAgent } from "@/app/actions/ai-agent";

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
  phase?: "design" | "build" | null;
  created_at: string | null;
  media: any;
}

interface Task {
  id: string;
  project_id: string;
  parent_task_id: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  phase?: "design" | "build" | null;
}

interface Dependency {
  task_id: string;
  depends_on_task_id: string;
}

interface ActivityLog {
  id: string;
  change_summary: string;
  created_at: string;
  changed_by: string;
}

interface ClientProps {
  project: Project;
  initialMilestones: Milestone[];
  tasks: Task[];
  dependencies: Dependency[];
  activities: ActivityLog[];
  displayName: string;
  isFreeTier: boolean;
  currentPhase: string;
}

export default function ProjectMilestonesClient({
  project,
  initialMilestones,
  tasks,
  dependencies,
  activities,
  displayName,
  isFreeTier,
  currentPhase
}: ClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Phase switching state
  const [activePhase, setActivePhase] = useState<"design" | "build">((currentPhase === "build" ? "build" : "design") as "design" | "build");

  // Floating Chatbot States
  const [showAgentChat, setShowAgentChat] = useState(false);
  const [inputMessage, setInputMessage] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [pendingToolCalls, setPendingToolCalls] = useState<any[] | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Hello ${displayName}! I am your MarmotPM Project AI Agent. 🤖\n\nI have loaded your project snapshot and latest history log as context. I can help with anything regarding the project, including:\n\n• **Creating** milestones, tasks, or subtasks\n• **Editing** any existing items (title, priority, status, deadline, assignees)\n• **Deleting** any item\n• **Answering questions** or offering technical stack and architecture suggestions.\n\nAll CRUD actions will ask for your confirmation before executing. How can I help you today?`
    }
  ]);

  const filteredMilestones = initialMilestones.filter(
    (m) => (m.phase || "design") === activePhase
  );

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;
    
    const userMsg = {
      id: Date.now().toString(),
      role: "user",
      content: text
    };
    
    const updatedHistory = [...chatMessages, userMsg];
    setChatMessages(updatedHistory);
    setInputMessage("");
    setIsChatLoading(true);
    
    try {
      const apiHistory = updatedHistory.map(m => ({
        role: m.role,
        content: m.content,
        name: m.name,
        tool_calls: m.tool_calls,
        tool_call_id: m.tool_call_id
      }));
      
      const res = await runProjectAgent(project.id, apiHistory);
      
      if (res.error) {
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: `Error: ${res.error}`
        }]);
      } else if (res.status === "requires_confirmation" && res.toolCalls) {
        setPendingToolCalls(res.toolCalls);
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: res.message || "I need your confirmation to proceed.",
          toolCalls: res.toolCalls,
          tool_calls: res.toolCalls.map((tc: any) => ({
            id: tc.id,
            type: "function",
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.args)
            }
          }))
        }]);
      } else {
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: res.response || ""
        }]);
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: "assistant",
        content: `Error: ${err.message || "Something went wrong"}`
      }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleConfirmAction = async (toolCalls: any[]) => {
    setIsChatLoading(true);
    setPendingToolCalls(null);
    
    setChatMessages(prev => prev.map(m => m.toolCalls ? { ...m, toolCalls: undefined } : m));
    
    try {
      const apiHistory = chatMessages.map(m => ({
        role: m.role,
        content: m.content,
        name: m.name,
        tool_calls: m.tool_calls,
        tool_call_id: m.tool_call_id
      }));
      
      const res = await runProjectAgent(project.id, apiHistory, toolCalls, undefined);
      
      if (res.error) {
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: `Error: ${res.error}`
        }]);
      } else if (res.status === "requires_confirmation" && res.toolCalls) {
        setPendingToolCalls(res.toolCalls);
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: res.message || "I need another confirmation to proceed.",
          toolCalls: res.toolCalls,
          tool_calls: res.toolCalls.map((tc: any) => ({
            id: tc.id,
            type: "function",
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.args)
            }
          }))
        }]);
      } else {
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: res.response || ""
        }]);
        startTransition(() => {
          router.refresh();
        });
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: "assistant",
        content: `Error: ${err.message || "Something went wrong"}`
      }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleCancelAction = async (toolCalls: any[]) => {
    setIsChatLoading(true);
    setPendingToolCalls(null);
    
    setChatMessages(prev => prev.map(m => m.toolCalls ? { ...m, toolCalls: undefined } : m));
    
    try {
      const apiHistory = chatMessages.map(m => ({
        role: m.role,
        content: m.content,
        name: m.name,
        tool_calls: m.tool_calls,
        tool_call_id: m.tool_call_id
      }));
      
      const res = await runProjectAgent(
        project.id,
        apiHistory,
        undefined,
        toolCalls.map(tc => ({ id: tc.id, name: tc.name }))
      );
      
      if (res.error) {
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: `Error: ${res.error}`
        }]);
      } else if (res.status === "requires_confirmation" && res.toolCalls) {
        setPendingToolCalls(res.toolCalls);
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: res.message || "I need your confirmation to proceed.",
          toolCalls: res.toolCalls,
          tool_calls: res.toolCalls.map((tc: any) => ({
            id: tc.id,
            type: "function",
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.args)
            }
          }))
        }]);
      } else {
        setChatMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: "assistant",
          content: res.response || ""
        }]);
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: "assistant",
        content: `Error: ${err.message || "Something went wrong"}`
      }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Drawer / Panel States
  const [showActivity, setShowActivity] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState<Milestone | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Form State
  const [title, setTitle] = useState("");
  const [descriptionPoints, setDescriptionPoints] = useState<string[]>([""]);
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [status, setStatus] = useState<"todo" | "in_progress" | "done" | "blocked">("todo");
  const [deadline, setDeadline] = useState("");
  const [dependsOnTaskId, setDependsOnTaskId] = useState("");

  // Media upload state
  const [mediaFiles, setMediaFiles] = useState<FileList | null>(null);
  const [existingMedia, setExistingMedia] = useState<string[]>([]);
  const [newMediaFiles, setNewMediaFiles] = useState<FileList | null>(null);

  // Notifications State (Mock notifications for rich aesthetics)
  const [notifications, setNotifications] = useState([
    { id: 1, text: `Project "${project.name}" milestones are ready to view.`, read: false, time: "Just now" },
    { id: 2, text: "Welcome to your new AI-powered project workspace!", read: true, time: "2 hours ago" },
  ]);

  // AI Agent States
  const [isGeneratingTasks, setIsGeneratingTasks] = useState(false);
  const [generationStep, setGenerationStep] = useState(1);
  const [generationMode, setGenerationMode] = useState<"features" | "remaining">("features");
  const [isVerifyingDesign, setIsVerifyingDesign] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    verified: boolean;
    message: string;
    missingFields?: string[];
  } | null>(null);
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  // AI Generator Steps definitions for premium UI loader
  const featuresAgentSteps = [
    "Reading product title, description, and blueprint snapshot structure...",
    "Cooperative Planner Agent is drafting Features milestone (Common & Core)...",
    "Verifier Agent is auditing Common & Core features compliance and verification prompts...",
    "Planner Agent is resolving Critic feedback and finalizing Features design tasks...",
    "Saving verified Features milestone, tasks, and subtasks into DB, updating snapshot, and creating audit history log..."
  ];

  const remainingAgentSteps = [
    "Reading completed Features specifications from project snapshot...",
    "Cooperative Planner Agent is drafting Architecture, Services, Database, UI sitemap, Tools, and Extensions milestones...",
    "Verifier Agent is auditing tasks compliance, sitemap elements, and database schema dependencies...",
    "Planner Agent is resolving Critic feedback and finalizing remaining design tasks...",
    "Saving verified milestones, tasks, and subtasks into DB, updating snapshot, and creating audit history log..."
  ];

  const handleGenerateAITasks = async () => {
    setGenerationMode("features");
    setIsGeneratingTasks(true);
    setGenerationStep(0);
    setErrorMsg("");

    const stepsToUse = featuresAgentSteps;

    // Simulate agent cooperative progression steps for premium wow-factor feel
    const stepInterval = setInterval(() => {
      setGenerationStep(prev => {
        if (prev < stepsToUse.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, 4500);

    try {
      const res = await generateDesignTasksAction(project.id);
      clearInterval(stepInterval);

      if (res.error) {
        setErrorMsg(res.error);
        setIsGeneratingTasks(false);
      } else {
        setGenerationStep(stepsToUse.length - 1);
        setTimeout(() => {
          setIsGeneratingTasks(false);
          setNotifications(prev => [
            { id: Date.now(), text: `AI Planner successfully generated verified Features milestone.`, read: false, time: "Just now" },
            ...prev
          ]);
          startTransition(() => {
            router.refresh();
          });
        }, 1500);
      }
    } catch {
      clearInterval(stepInterval);
      setErrorMsg("An unexpected error occurred during AI plan generation.");
      setIsGeneratingTasks(false);
    }
  };

  const handleGenerateRemainingTasks = async () => {
    setGenerationMode("remaining");
    setIsGeneratingTasks(true);
    setGenerationStep(0);
    setErrorMsg("");

    const stepsToUse = remainingAgentSteps;

    // Simulate agent cooperative progression steps for premium wow-factor feel
    const stepInterval = setInterval(() => {
      setGenerationStep(prev => {
        if (prev < stepsToUse.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, 4500);

    try {
      const res = await generateRemainingDesignTasksAction(project.id);
      clearInterval(stepInterval);

      if (res.error) {
        setErrorMsg(res.error);
        setIsGeneratingTasks(false);
      } else {
        setGenerationStep(stepsToUse.length - 1);
        setTimeout(() => {
          setIsGeneratingTasks(false);
          setNotifications(prev => [
            { id: Date.now(), text: `AI Planner successfully generated remaining design milestones.`, read: false, time: "Just now" },
            ...prev
          ]);
          startTransition(() => {
            router.refresh();
          });
        }, 1500);
      }
    } catch {
      clearInterval(stepInterval);
      setErrorMsg("An unexpected error occurred during remaining AI plan generation.");
      setIsGeneratingTasks(false);
    }
  };

  const handleVerifyDesignPhase = async () => {
    setIsVerifyingDesign(true);
    setErrorMsg("");

    try {
      const res = await verifyDesignPhaseAction(project.id);
      setIsVerifyingDesign(false);

      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setVerificationResult({
          verified: !!res.verified,
          message: res.message || "",
          missingFields: res.missingFields || []
        });
        setShowVerificationModal(true);
        if (res.verified) {
          setNotifications(prev => [
            { id: Date.now(), text: "System design specifications approved! Transitioned to BUILD phase.", read: false, time: "Just now" },
            ...prev
          ]);
          startTransition(() => {
            router.refresh();
          });
        }
      }
    } catch {
      setErrorMsg("An unexpected error occurred during design phase verification.");
      setIsVerifyingDesign(false);
    }
  };

  // Handle open Add Modal
  const openAddModal = () => {
    setTitle("");
    setDescriptionPoints([""]);
    setPriority("medium");
    setStatus("todo");
    setDeadline("");
    setDependsOnTaskId("");
    setMediaFiles(null);
    setErrorMsg("");
    setShowAddModal(true);
  };

  // Handle open Edit Modal
  const openEditModal = (milestone: Milestone) => {
    const existingDep = dependencies.find(d => d.task_id === milestone.id);
    setTitle(milestone.title);
    const parsedPoints = parseDescription(milestone.description);
    setDescriptionPoints(parsedPoints.length > 0 ? parsedPoints : [""]);
    setPriority(milestone.priority);
    setStatus(milestone.status);
    setDeadline(milestone.deadline ? new Date(milestone.deadline).toISOString().split("T")[0] : "");
    setDependsOnTaskId(existingDep ? existingDep.depends_on_task_id : "none");
    
    // Set existing media
    const mMedia = milestone.media && typeof milestone.media === "object" && milestone.media[milestone.id] 
      ? milestone.media[milestone.id] 
      : [];
    setExistingMedia(Array.isArray(mMedia) ? mMedia : []);
    setNewMediaFiles(null);

    setErrorMsg("");
    setShowEditModal(milestone);
  };

  // Submit Milestone Creation
  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg("Milestone title is required");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    const description = descriptionPoints.filter(p => p.trim() !== "").join("\n");

    const formData = new FormData();
    formData.append("projectId", project.id);
    formData.append("title", title);
    formData.append("description", description);
    formData.append("priority", priority);
    formData.append("status", status);
    formData.append("deadline", deadline);
    formData.append("dependsOnTaskId", dependsOnTaskId);
    formData.append("phase", activePhase);
    
    if (mediaFiles) {
      for (let i = 0; i < mediaFiles.length; i++) {
        formData.append("mediaFiles", mediaFiles[i]);
      }
    }

    const res = await createMilestoneAction(formData);
    setIsSubmitting(false);

    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setShowAddModal(false);
      // Trigger simple local notification
      setNotifications(prev => [
        { id: Date.now(), text: `Milestone "${title}" added successfully.`, read: false, time: "Just now" },
        ...prev
      ]);
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Submit Milestone Update
  const handleUpdateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditModal) return;
    if (!title.trim()) {
      setErrorMsg("Milestone title is required");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg("");

    const description = descriptionPoints.filter(p => p.trim() !== "").join("\n");

    const formData = new FormData();
    formData.append("milestoneId", showEditModal.id);
    formData.append("projectId", project.id);
    formData.append("title", title);
    formData.append("description", description);
    formData.append("priority", priority);
    formData.append("status", status);
    formData.append("deadline", deadline);
    formData.append("dependsOnTaskId", dependsOnTaskId);
    formData.append("existingMedia", JSON.stringify(existingMedia));
    formData.append("phase", showEditModal.phase || activePhase);

    if (newMediaFiles) {
      for (let i = 0; i < newMediaFiles.length; i++) {
        formData.append("mediaFiles", newMediaFiles[i]);
      }
    }

    const res = await updateMilestoneAction(formData);
    setIsSubmitting(false);

    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setShowEditModal(null);
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Handle Delete Milestone
  const handleDeleteMilestone = async (milestoneId: string) => {
    if (!confirm("Are you sure you want to delete this milestone? Any sub-tasks will be preserved or handled accordingly.")) return;
    
    const res = await deleteMilestoneAction(milestoneId, project.id);
    if (res.error) {
      alert(res.error);
    } else {
      startTransition(() => {
        router.refresh();
      });
    }
  };

  // Dynamic progress calculation per milestone
  const calculateMilestoneProgress = (milestone: Milestone) => {
    const subTasks = tasks.filter(t => t.parent_task_id === milestone.id);
    if (subTasks.length === 0) {
      // Fallback to milestone's own status
      if (milestone.status === "done") return 100;
      if (milestone.status === "in_progress") return 50;
      return 0;
    }
    const completedTasks = subTasks.filter(t => t.status === "done");
    return Math.round((completedTasks.length / subTasks.length) * 100);
  };

  // Dynamic overall status calculation (percentage of milestones completed)
  const calculateOverallStatus = () => {
    const phaseMilestones = initialMilestones.filter(m => (m.phase || "design") === activePhase);
    if (phaseMilestones.length === 0) return 0;
    const completedMilestones = phaseMilestones.filter(m => m.status === "done");
    return Math.round((completedMilestones.length / phaseMilestones.length) * 100);
  };

  const overallProgress = calculateOverallStatus();

  // Check if Features milestone is 100% complete
  const featuresMilestone = initialMilestones.find(
    m => m.title.toLowerCase() === "features" && (m.phase || "design") === "design"
  );
  const isFeaturesComplete = featuresMilestone 
    ? calculateMilestoneProgress(featuresMilestone) === 100 
    : false;

  // Check if any remaining design phase milestones are already generated
  const hasRemainingMilestones = initialMilestones.some(
    m => ["architecture", "database", "ui", "services", "external tools", "extensions"].includes(m.title.toLowerCase()) && (m.phase || "design") === "design"
  );

  const showRemainingTasksPrompt = isFeaturesComplete && !hasRemainingMilestones && activePhase === "design";

  // Map milestone dependency display name
  const getDependencyName = (milestoneId: string) => {
    const dep = dependencies.find(d => d.task_id === milestoneId);
    if (!dep) return null;
    const parentMilestone = initialMilestones.find(m => m.id === dep.depends_on_task_id);
    return parentMilestone ? parentMilestone.title : null;
  };

  // Formats date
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
      {/* Grid background matching user request */}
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

          {/* Project Details Badge */}
          <div className="mb-6 p-4 rounded-2xl bg-muted/40 border border-border flex flex-col gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-marmot-orange" />
              <span className="text-xs font-extrabold uppercase text-muted-foreground tracking-wider truncate max-w-[80%]">
                Current Project
              </span>
            </div>
            <h4 className="text-sm font-bold text-foreground truncate" title={project.name}>
              {project.name}
            </h4>
            {project.type && (
              <span className="text-[10px] self-start font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-marmot-orange/10 border border-marmot-orange/20 text-marmot-orange">
                {project.type === "WebApp" ? "Web App" : project.type}
              </span>
            )}
          </div>

          {/* Status Rings Indicator */}
          <div className="mb-6 p-5 rounded-3xl bg-card border border-border flex flex-col items-center justify-center shadow-inner relative group shrink-0">
            <div className="relative w-28 h-28 flex items-center justify-center mb-3">
              {/* Circular SVG Ring */}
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
                  strokeDashoffset={`${2 * Math.PI * 40 * (1 - overallProgress / 100)}`}
                  strokeLinecap="round"
                />
              </svg>
              {/* Inner content */}
              <div className="absolute flex flex-col items-center justify-center">
                <span className="text-xl font-heading font-extrabold text-foreground">{overallProgress}%</span>
              </div>
            </div>
            <span className="text-sm font-bold text-muted-foreground uppercase tracking-widest text-center">Status</span>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-2 flex-1">
            <Link href="/projects" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-all">
              <LayoutDashboard className="w-5 h-5" />
              My Projects
            </Link>
            <Link href="/profile" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-colors">
              <Settings className="w-5 h-5" />
              Profile
            </Link>
            <Link href="#" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-colors">
              <Compass className="w-5 h-5" />
              Explore Projects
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
          
          {/* Header & Breadcrumbs / Actions */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-2 border-b border-border/40">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Link href="/projects" className="hover:text-marmot-orange transition-colors">My Projects</Link>
                <ChevronRight className="w-3 h-3" />
                <span className="text-foreground/80 truncate max-w-[150px]">{project.name}</span>
                <ChevronRight className="w-3 h-3" />
                <span className="text-marmot-orange font-bold">Milestones</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-heading font-extrabold tracking-tight text-foreground flex items-center gap-3">
                Project Milestones
                {isPending && <Loader2 className="w-5 h-5 animate-spin text-marmot-orange" />}
              </h1>
              <p className="text-muted-foreground text-sm max-w-2xl">
                {project.description || "Track your core project releases, milestones, dependencies and overall tasks completion."}
              </p>
            </div>

            {/* Quick Actions Panel */}
            <div className="flex items-center gap-3 self-end md:self-center shrink-0 relative">
              
              {/* Notification Popover Trigger */}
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

              {/* Notification Dropdown Menu */}
              <AnimatePresence>
                {showNotifications && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setShowNotifications(false)}></div>
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-14 w-80 bg-card border border-border rounded-2xl shadow-xl p-4 z-40 animate-in fade-in zoom-in-95"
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

              {/* Activity Timeline Trigger */}
              <button 
                onClick={() => setShowActivity(true)}
                className="flex items-center gap-2 bg-card border border-border hover:bg-muted/50 text-foreground px-4 py-3 rounded-xl shadow-sm transition-all text-sm font-semibold cursor-pointer shrink-0"
              >
                <Activity className="w-4 h-4 text-marmot-teal" />
                Activity
              </button>

              {/* Verify Design Phase Button */}
              {initialMilestones.length > 0 && (
                <button 
                  onClick={handleVerifyDesignPhase}
                  disabled={isVerifyingDesign}
                  className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white px-4 py-3 rounded-xl shadow-md hover:shadow-lg transition-all text-sm font-bold tracking-wide cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isVerifyingDesign ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Verify Design Phase
                    </>
                  )}
                </button>
              )}

              {/* Add Milestone Trigger */}
              <button 
                onClick={openAddModal}
                className="flex items-center gap-2 bg-marmot-orange hover:bg-marmot-orange/90 text-white px-4 py-3 rounded-xl shadow-md hover:shadow-lg transition-all text-sm font-bold tracking-wide cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                Add Milestone
              </button>
            </div>
          </div>

          {/* Phase Selector Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-card/60 backdrop-blur-md border border-border rounded-2xl w-fit shadow-sm z-10 relative">
            <button
              onClick={() => setActivePhase("design")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-300 relative cursor-pointer ${
                activePhase === "design"
                  ? "bg-gradient-to-r from-marmot-orange to-amber-500 text-white shadow-md shadow-marmot-orange/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Phase 1: Design Phase
            </button>
            <button
              onClick={() => setActivePhase("build")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all duration-300 relative cursor-pointer ${
                activePhase === "build"
                  ? "bg-gradient-to-r from-marmot-orange to-amber-500 text-white shadow-md shadow-marmot-orange/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              }`}
            >
              <FolderGit2 className="w-4 h-4" />
              Phase 2: Build Phase
            </button>
          </div>

          {/* Global Error Message Alert */}
          {errorMsg && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-2xl text-xs font-semibold flex items-center gap-2.5 shadow-sm animate-in slide-in-from-top-2">
              <AlertCircle className="w-4.5 h-4.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Milestones Listing */}
          {filteredMilestones.length === 0 ? (
            activePhase === "design" ? (
              /* Beautiful empty state with AI Agent Trigger */
              <div className="flex flex-col gap-8 max-w-4xl mx-auto animate-in fade-in duration-300">
                
                {/* AI Agent Generator Glassmorphism Hero Banner */}
                <div className="relative bg-card/45 backdrop-blur-lg border border-border rounded-3xl p-8 shadow-xl overflow-hidden flex flex-col md:flex-row gap-8 items-center">
                  <div className="absolute -top-16 -right-16 w-48 h-48 bg-gradient-to-br from-marmot-orange/30 to-marmot-teal/30 rounded-full blur-3xl opacity-50"></div>
                  <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-gradient-to-br from-marmot-orange/30 to-amber-500/30 rounded-full blur-3xl opacity-50"></div>
                  
                  <div className="flex-1 space-y-4 z-10 relative">
                    <div className="inline-flex items-center gap-2 bg-marmot-orange/15 border border-marmot-orange/30 px-3 py-1 rounded-full text-xs font-bold text-marmot-orange tracking-wide uppercase">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                      Agentic AI Planner Enabled
                    </div>
                    
                    <h3 className="text-2xl md:text-3xl font-heading font-extrabold text-foreground tracking-tight">
                      Generate Verified Milestones Tree via AI Agent
                    </h3>
                    
                    <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
                      Let our multi-agent cooperative loop automatically outline all necessary design phase milestones, tasks, and subtasks tailored to your project.
                      The AI **does not make choices for you**—it suggests recommendations and embeds prompt questions directly in task descriptions for you to answer.
                    </p>

                    <div className="bg-muted/30 border border-border/80 rounded-2xl p-4 text-xs space-y-2 text-muted-foreground max-w-2xl">
                      <p className="font-extrabold text-foreground uppercase tracking-wider text-[10px]">🤖 Verified Cooperative Workflow:</p>
                      <ul className="list-disc pl-4 space-y-1">
                        <li>First milestone is strictly <strong className="text-foreground">Features</strong>, split into <strong className="text-foreground">Common & Core</strong> tasks.</li>
                        <li>Critic Agent checks each step to ensure task quality and validation completeness.</li>
                      </ul>
                    </div>
                  </div>

                  <div className="shrink-0 z-10 flex flex-col gap-3 w-full md:w-auto items-center justify-center">
                    <button
                      onClick={handleGenerateAITasks}
                      className="w-full md:w-auto flex items-center justify-center gap-2 bg-marmot-orange hover:bg-marmot-orange/95 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl font-extrabold tracking-wide transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer text-sm"
                    >
                      <Sparkles className="w-4 h-4 fill-white stroke-[2.5]" />
                      Trigger AI Planner Agent
                    </button>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest text-center block">Powered by OpenAI</span>
                  </div>
                </div>

                {/* Or Divider */}
                <div className="flex items-center gap-4 text-muted-foreground font-extrabold text-xs uppercase tracking-widest justify-center">
                  <div className="h-[1px] bg-border flex-1 max-w-[120px]"></div>
                  <span>Or Create Manually</span>
                  <div className="h-[1px] bg-border flex-1 max-w-[120px]"></div>
                </div>

                {/* Manual Milestone Empty State */}
                <div className="bg-card/40 backdrop-blur-md border border-border rounded-3xl p-12 shadow-sm flex flex-col items-center justify-center text-center max-w-2xl mx-auto w-full">
                  <div className="w-16 h-16 bg-muted/60 rounded-full flex items-center justify-center mb-4 border border-border">
                    <Plus className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h4 className="text-lg font-heading font-extrabold text-foreground mb-1.5">Define milestones yourself</h4>
                  <p className="text-muted-foreground text-xs max-w-sm mb-6 leading-relaxed">
                    Start from scratch by manually declaring milestones, tasks, and dependencies.
                  </p>
                  <button 
                    onClick={openAddModal}
                    className="flex items-center gap-2 bg-card border border-border hover:bg-muted/50 text-foreground px-5 py-3 rounded-xl shadow-sm transition-all text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    Add Manual Milestone
                  </button>
                </div>

              </div>
            ) : (
              /* Build Phase Empty State */
              <div className="bg-card/40 backdrop-blur-md border border-border rounded-3xl p-12 shadow-sm flex flex-col items-center justify-center text-center max-w-2xl mx-auto w-full animate-in fade-in duration-300">
                <div className="w-16 h-16 bg-muted/60 rounded-full flex items-center justify-center mb-4 border border-border">
                  <FolderGit2 className="w-8 h-8 text-muted-foreground" />
                </div>
                <h4 className="text-lg font-heading font-extrabold text-foreground mb-1.5">No Build Phase Milestones Yet</h4>
                <p className="text-muted-foreground text-xs max-w-sm mb-6 leading-relaxed">
                  Once your design specifications are approved, you can start declaring build phase milestones and tracking software implementation!
                </p>
                <button 
                  onClick={openAddModal}
                  className="flex items-center gap-2 bg-card border border-border hover:bg-muted/50 text-foreground px-5 py-3 rounded-xl shadow-sm transition-all text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  Add Manual Build Milestone
                </button>
              </div>
            )
          ) : (
            /* Grid of Milestone Cards */
            <div className="grid grid-cols-1 gap-6">
              {showRemainingTasksPrompt && (
                <div className="relative bg-card/45 backdrop-blur-lg border border-marmot-orange/30 rounded-3xl p-8 shadow-xl overflow-hidden flex flex-col md:flex-row gap-8 items-center">
                  <div className="absolute -top-16 -right-16 w-48 h-48 bg-gradient-to-br from-marmot-orange/20 to-marmot-teal/20 rounded-full blur-3xl opacity-50"></div>
                  <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-gradient-to-br from-marmot-orange/20 to-amber-500/20 rounded-full blur-3xl opacity-50"></div>
                  
                  <div className="flex-1 space-y-4 z-10 relative">
                    <div className="inline-flex items-center gap-2 bg-marmot-orange/15 border border-marmot-orange/30 px-3 py-1 rounded-full text-xs font-bold text-marmot-orange tracking-wide uppercase">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                      Features Specifications Complete
                    </div>
                    
                    <h3 className="text-2xl md:text-3xl font-heading font-extrabold text-foreground tracking-tight">
                      Generate Remaining Design Tasks
                    </h3>
                    
                    <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl text-left">
                      Excellent! You have finalized the Feature requirements. Now you can generate the remaining design phase tasks (Architecture, Services, Database, UI Sitemap/Layout, External Tools, and Extensions) to complete the phase 1 design.
                    </p>
                  </div>

                  <div className="shrink-0 z-10 flex flex-col gap-3 w-full md:w-auto items-center justify-center">
                    <button
                      onClick={handleGenerateRemainingTasks}
                      className="w-full md:w-auto flex items-center justify-center gap-2 bg-marmot-orange hover:bg-marmot-orange/95 text-white px-6 py-4 rounded-xl shadow-lg hover:shadow-xl font-extrabold tracking-wide transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer text-sm"
                    >
                      <Sparkles className="w-4 h-4 fill-white stroke-[2.5]" />
                      Generate Remaining Tasks
                    </button>
                  </div>
                </div>
              )}

              {filteredMilestones.map((milestone) => {
                const progress = calculateMilestoneProgress(milestone);
                const depName = getDependencyName(milestone.id);

                return (
                  <div 
                    key={milestone.id}
                    onClick={() => router.push(`/projects/${project.id}/milestones/${milestone.id}`)}
                    className="group bg-card/85 backdrop-blur-md border border-border rounded-3xl p-6 shadow-sm hover:shadow-md hover:border-marmot-orange/40 transition-all duration-300 flex flex-col gap-5 relative overflow-hidden cursor-pointer"
                  >
                    {/* Glowing Accent Indicator */}
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-marmot-orange/40 group-hover:bg-marmot-orange transition-colors"></div>

                    {/* Card Top Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      
                      {/* Left: Title & Description */}
                      <div className="space-y-1.5 max-w-[65%]">
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-xl font-heading font-extrabold text-foreground group-hover:text-marmot-orange transition-colors">
                            {milestone.title}
                          </h3>
                          
                          {/* Quick Edit/Delete buttons */}
                          <div 
                            className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button 
                              onClick={() => openEditModal(milestone)}
                              className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-all cursor-pointer"
                              title="Edit Milestone"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              onClick={() => handleDeleteMilestone(milestone.id)}
                              className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-all cursor-pointer"
                              title="Delete Milestone"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="text-sm text-muted-foreground mt-1">
                          {parseDescription(milestone.description).length > 0 ? (
                            <ul className="list-disc pl-5 space-y-1">
                              {parseDescription(milestone.description).map((point, index) => (
                                <li key={index} className="text-xs leading-relaxed">{point}</li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-xs italic text-muted-foreground/75">No description provided.</span>
                          )}
                        </div>
                        
                        {/* Media display list */}
                        {(() => {
                          const mMedia = milestone.media && typeof milestone.media === "object" && milestone.media[milestone.id]
                            ? milestone.media[milestone.id]
                            : [];
                          if (Array.isArray(mMedia) && mMedia.length > 0) {
                            return (
                              <div className="mt-3 flex flex-wrap gap-2" onClick={e => e.stopPropagation()}>
                                {mMedia.map((url: string, index: number) => {
                                  const name = url.split("/").pop() || `Attachment ${index + 1}`;
                                  const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
                                  return (
                                    <a
                                      key={index}
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1.5 bg-muted/60 border border-border px-2.5 py-1 rounded-xl text-xs font-bold hover:bg-muted transition-colors text-foreground shadow-sm"
                                    >
                                      {isImg ? (
                                        <div className="relative w-4.5 h-4.5 rounded overflow-hidden shrink-0 border border-border">
                                          <Image src={url} alt={name} fill className="object-cover" unoptimized />
                                        </div>
                                      ) : (
                                        <FolderGit2 className="w-3.5 h-3.5 text-marmot-orange shrink-0" />
                                      )}
                                      <span className="truncate max-w-[120px]">{name.substring(name.indexOf("-") + 1)}</span>
                                    </a>
                                  );
                                })}
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>

                      {/* Right: Info Block */}
                      <div className="bg-muted/30 border border-border rounded-2xl p-4 shrink-0 flex flex-col gap-2.5 text-xs font-semibold max-w-full sm:max-w-xs relative overflow-hidden">
                        
                        {/* Deadline */}
                        <div className="flex items-center gap-2 text-foreground/80">
                          <Calendar className="w-4 h-4 text-marmot-orange shrink-0" />
                          <span className="truncate">Deadline: {formatDate(milestone.deadline)}</span>
                        </div>

                        {/* Priority Badge */}
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-marmot-teal shrink-0" />
                          <span className="text-muted-foreground">Priority:</span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${
                            milestone.priority === "high" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                            milestone.priority === "low" ? "bg-blue-500/5 border-blue-500/20 text-blue-500" :
                            "bg-amber-500/5 border-amber-500/20 text-amber-500"
                          }`}>
                            {milestone.priority}
                          </span>
                        </div>

                        {/* Status Badge */}
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="text-muted-foreground">Status:</span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${
                            milestone.status === "done" ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-500" :
                            milestone.status === "in_progress" ? "bg-sky-500/5 border-sky-500/20 text-sky-500" :
                            milestone.status === "blocked" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                            "bg-zinc-500/5 border-zinc-500/20 text-zinc-500"
                          }`}>
                            {milestone.status === "in_progress" ? "In Progress" : milestone.status}
                          </span>
                        </div>

                        {/* Dependency badge if exists */}
                        {depName && (
                          <div className="flex items-center gap-2 text-foreground/75 border-t border-border/40 pt-2 mt-1">
                            <Network className="w-3.5 h-3.5 text-marmot-orange shrink-0" />
                            <span className="text-[10px] truncate max-w-[130px]" title={`Depends on: ${depName}`}>
                              Depends on: <span className="font-bold">{depName}</span>
                            </span>
                          </div>
                        )}

                        {/* Drawer Button inside metadata */}
                        <button
                          onClick={() => router.push(`/projects/${project.id}/milestones/${milestone.id}`)}
                          className="mt-1 flex items-center justify-center gap-1.5 bg-marmot-orange hover:bg-marmot-orange/95 text-white w-full py-2.5 rounded-xl font-bold tracking-wide transition-all shadow-sm cursor-pointer border border-transparent hover:-translate-y-0.5 text-xs uppercase"
                        >
                          Go to Milestone
                          <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>

                    {/* Card Bottom Progress Bar */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                        <span className="flex items-center gap-1.5 uppercase tracking-wider">
                          <CheckSquare className="w-3.5 h-3.5 text-marmot-orange" />
                          Milestone Completion
                        </span>
                        <span className="text-foreground">{progress}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-muted rounded-full overflow-hidden relative border border-border/30">
                        <div 
                          className="h-full bg-gradient-to-r from-marmot-orange to-marmot-teal rounded-full transition-all duration-700 ease-out relative"
                          style={{ width: `${progress}%` }}
                        >
                          <div className="absolute top-0 right-0 w-2.5 h-full bg-white/40 blur-xs"></div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* 1. SLIDING ACTIVITY PANEL (Timeline Drawer) */}
      <AnimatePresence>
        {showActivity && (
          <>
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowActivity(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs"
            ></motion.div>
            
            {/* Drawer */}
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

              {/* Timeline content */}
              <div className="flex-1 overflow-y-auto scrollbar-thin pr-2 -mr-2 space-y-6">
                {activities.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No activity logs recorded yet.
                  </div>
                ) : (
                  <div className="relative border-l border-border pl-6 ml-3 space-y-6">
                    {activities.map((act) => (
                      <div key={act.id} className="relative group">
                        {/* Dot indicator */}
                        <div className="absolute -left-[30px] top-1 w-4 h-4 bg-background border-2 border-marmot-orange rounded-full flex items-center justify-center">
                          <div className="w-1.5 h-1.5 bg-marmot-orange rounded-full"></div>
                        </div>

                        {/* Log Text */}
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



      {/* 3. ADD MILESTONE MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-lg rounded-3xl p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-250 flex flex-col max-h-[90vh]">
            
            <button 
              onClick={() => setShowAddModal(false)}
              className="absolute right-6 top-6 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="mb-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-marmot-orange/10 text-marmot-orange rounded-lg">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                </div>
                <h2 className="text-2xl font-heading font-extrabold tracking-tight">Create Milestone</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">Define a major project roadmap milestone.</p>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs font-semibold animate-in slide-in-from-top-2">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddMilestone} className="space-y-4 overflow-y-auto pr-1 -mr-1 scrollbar-thin">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Milestone Title <span className="text-destructive">*</span></label>
                <input 
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Database Architecture Setup" 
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
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Dependent On</label>
                  <div className="relative">
                    <select
                      value={dependsOnTaskId}
                      onChange={(e) => setDependsOnTaskId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="none">None</option>
                      {initialMilestones.map(m => (
                        <option key={m.id} value={m.id}>{m.title}</option>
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
                  onClick={() => setShowAddModal(false)}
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
                    "Create Milestone"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. EDIT MILESTONE MODAL */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-lg rounded-3xl p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-250 flex flex-col max-h-[90vh]">
            
            <button 
              onClick={() => setShowEditModal(null)}
              className="absolute right-6 top-6 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="mb-6">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-marmot-orange/10 text-marmot-orange rounded-lg">
                  <Edit className="w-5 h-5" />
                </div>
                <h2 className="text-2xl font-heading font-extrabold tracking-tight">Edit Milestone</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">Modify your roadmap milestone configurations.</p>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-xs font-semibold animate-in slide-in-from-top-2">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleUpdateMilestone} className="space-y-4 overflow-y-auto pr-1 -mr-1 scrollbar-thin">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Milestone Title <span className="text-destructive">*</span></label>
                <input 
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-muted/40 border border-border focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all text-sm text-foreground" 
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

              {/* 🤖 AI Specs Completion Assistant for Milestone */}
              <AiSpecAssistant
                key={showEditModal.id}
                projectId={project.id}
                itemId={showEditModal.id}
                itemType="milestone"
                onConfirm={(pointsToAppend) => {
                  const currentPoints = descriptionPoints.filter(p => p.trim() !== "");
                  const newPoints = currentPoints.length === 0 ? pointsToAppend : [...currentPoints, ...pointsToAppend];
                  setDescriptionPoints(newPoints);
                }}
              />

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
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Dependent On</label>
                  <div className="relative">
                    <select
                      value={dependsOnTaskId}
                      onChange={(e) => setDependsOnTaskId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-muted/40 text-sm focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none cursor-pointer text-foreground appearance-none"
                    >
                      <option value="none">None</option>
                      {initialMilestones
                        .filter(m => m.id !== showEditModal.id) // Avoid self-dependency!
                        .map(m => (
                          <option key={m.id} value={m.id}>{m.title}</option>
                        ))}
                    </select>
                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Edit Media Section */}
              <div className="space-y-3 pt-2">
                {existingMedia.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Existing Media Attachments</label>
                    <div className="flex flex-col gap-2 bg-muted/20 border border-border/80 p-3 rounded-2xl max-h-40 overflow-y-auto scrollbar-thin">
                      {existingMedia.map((url, idx) => {
                        const name = url.split("/").pop() || `Media ${idx + 1}`;
                        const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
                        return (
                          <div key={idx} className="flex items-center justify-between gap-3 text-xs bg-card border border-border p-2 rounded-xl">
                            <div className="flex items-center gap-2 truncate">
                              {isImg ? (
                                <Image src={url} alt={name} width={24} height={24} className="rounded object-cover border border-border shrink-0" unoptimized />
                              ) : (
                                <FolderGit2 className="w-4 h-4 text-marmot-orange" />
                              )}
                              <span className="truncate max-w-[200px] text-foreground font-semibold">{name.substring(name.indexOf("-") + 1)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setExistingMedia(prev => prev.filter((_, i) => i !== idx))}
                              className="text-xs text-destructive hover:underline font-bold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider block">Upload New Media Files</label>
                  <input 
                    type="file"
                    multiple
                    onChange={(e) => setNewMediaFiles(e.target.files)}
                    className="w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-marmot-orange file:text-white hover:file:bg-marmot-orange/90 file:cursor-pointer border border-border bg-muted/20 p-2 rounded-xl focus:outline-none cursor-pointer" 
                  />
                </div>
              </div>

              <div className="pt-6 border-t border-border flex items-center justify-end gap-3 mt-4">
                <button 
                  type="button"
                  onClick={() => setShowEditModal(null)}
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
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. AI AGENT GENERATION GLASSMORPHISM OVERLAY */}
      {isGeneratingTasks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xl animate-in fade-in duration-300">
          <div className="bg-card/75 border border-border max-w-lg w-full rounded-3xl p-8 shadow-2xl relative overflow-hidden flex flex-col items-center justify-center text-center space-y-6">
            <div className="absolute -top-16 -right-16 w-36 h-36 bg-gradient-to-br from-marmot-orange/20 to-marmot-teal/20 rounded-full blur-2xl opacity-40"></div>
            
            {/* Spinning Robot / Sparkles Loader */}
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div className="absolute inset-0 bg-marmot-orange/10 rounded-full animate-ping opacity-75"></div>
              <div className="w-16 h-16 bg-gradient-to-tr from-marmot-orange to-amber-500 rounded-full flex items-center justify-center shadow-lg border border-white/20">
                <Sparkles className="w-8 h-8 text-white animate-spin" />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-heading font-extrabold text-foreground tracking-tight flex items-center justify-center gap-2">
                🤖 AI Agent Cooperative Planner
              </h3>
              <p className="text-muted-foreground text-xs font-semibold max-w-xs uppercase tracking-wider">
                Planning design milestones, tasks & subtasks
              </p>
            </div>

            {/* Agent Progress Step Display */}
            <div className="w-full bg-muted/40 border border-border p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between text-xs font-extrabold text-muted-foreground uppercase tracking-widest border-b border-border/40 pb-2 mb-2">
                <span>Agent Loop Status</span>
                <span className="text-marmot-orange">Iteration {generationStep >= 3 ? 2 : 1}/3</span>
              </div>
              
              <div className="space-y-3 text-left">
                {(generationMode === "features" ? featuresAgentSteps : remainingAgentSteps).map((step, idx) => {
                  const isActive = idx === generationStep;
                  const isDone = idx < generationStep;
                  return (
                    <div key={idx} className="flex items-start gap-2.5 text-xs transition-opacity duration-300">
                      {isDone ? (
                        <span className="text-emerald-500 font-extrabold shrink-0">✓</span>
                      ) : isActive ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-marmot-orange shrink-0 mt-0.5" />
                      ) : (
                        <span className="text-muted-foreground/30 font-bold shrink-0">•</span>
                      )}
                      <span className={`leading-normal ${isActive ? "text-foreground font-bold" : isDone ? "text-muted-foreground/80 font-medium line-through" : "text-muted-foreground/40 font-medium"}`}>
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-[10px] text-muted-foreground italic leading-relaxed max-w-xs">
              The Planner and Critic Agents are collaborating in a self-correction feedback loop. Please do not close this window.
            </p>
          </div>
        </div>
      )}

      {/* 5. DESIGN PHASE VERIFICATION AUDIT RESULTS MODAL */}
      {showVerificationModal && verificationResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-lg rounded-3xl p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-250 flex flex-col">
            
            <button 
              onClick={() => setShowVerificationModal(false)}
              className="absolute right-6 top-6 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <div className="mb-6 flex flex-col items-center text-center">
              {verificationResult.verified ? (
                <>
                  <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded-full flex items-center justify-center mb-4">
                    <ShieldCheck className="w-8 h-8 animate-bounce" />
                  </div>
                  <h2 className="text-2xl font-heading font-extrabold text-foreground tracking-tight">Design Audit Approved!</h2>
                  <p className="text-xs text-muted-foreground mt-1.5 uppercase tracking-widest font-extrabold text-emerald-500">Milestone Phase Finalized</p>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-full flex items-center justify-center mb-4">
                    <AlertCircle className="w-8 h-8 animate-pulse" />
                  </div>
                  <h2 className="text-2xl font-heading font-extrabold text-foreground tracking-tight">Design Audit Incomplete</h2>
                  <p className="text-xs text-muted-foreground mt-1.5 uppercase tracking-widest font-extrabold text-rose-500">More Details Required</p>
                </>
              )}
            </div>

            <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-1 -mr-1 scrollbar-thin">
              <div className="bg-muted/40 border border-border p-5 rounded-2xl text-sm leading-relaxed text-muted-foreground">
                {verificationResult.message}
              </div>

              {!verificationResult.verified && verificationResult.missingFields && verificationResult.missingFields.length > 0 && (
                <div className="space-y-2 bg-rose-500/5 border border-rose-500/10 p-4 rounded-2xl">
                  <p className="text-xs font-bold text-rose-500 uppercase tracking-wider block">⚠️ Missing Specifications Flagged by AI Auditor:</p>
                  <ul className="list-disc pl-4 text-xs text-muted-foreground space-y-1.5">
                    {verificationResult.missingFields.map((field, idx) => (
                      <li key={idx} className="leading-relaxed">
                        <strong className="text-foreground">{field}</strong>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[10px] text-muted-foreground leading-relaxed pt-2">
                    💡 <em>Tip: Go back to your task descriptions and make sure you have fully entered your decisions. Then check them off as completed!</em>
                  </p>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-border flex items-center justify-end gap-3 mt-6">
              <button 
                onClick={() => setShowVerificationModal(false)}
                className="px-6 py-2.5 rounded-xl bg-marmot-orange hover:bg-marmot-orange/90 text-white font-extrabold text-sm shadow-md transition-all cursor-pointer w-full text-center"
              >
                Okay, Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. AI AGENT CHATBOT FLOATING CORNER BUTTON & CHAT DRAWER */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3 font-sans">
        {/* Chat Drawer */}
        <AnimatePresence>
          {showAgentChat && (
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 50, scale: 0.95 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="bg-card/95 backdrop-blur-md border border-border w-96 max-w-[90vw] h-[550px] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="bg-gradient-to-r from-marmot-orange to-amber-500 p-4 text-white flex items-center justify-between shadow-md shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-1 bg-white/10 rounded-lg">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div className="text-left">
                    <h3 className="font-heading font-extrabold text-sm tracking-wide leading-tight">MarmotPM Project AI Agent</h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">Active Context</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setShowAgentChat(false)}
                  className="p-1 hover:bg-white/10 text-white rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin bg-muted/20">
                {chatMessages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <div key={msg.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"} space-y-1`}>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-1">
                        {isUser ? "You" : "AI Agent"}
                      </span>
                      <div className={`p-3 rounded-2xl max-w-[85%] text-xs shadow-sm border ${
                        isUser
                          ? "bg-marmot-orange border-marmot-orange/30 text-white rounded-tr-none text-left"
                          : "bg-card border-border text-foreground rounded-tl-none text-left"
                      }`}>
                        <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed">
                          {msg.content}
                        </div>

                         {/* Confirmation UI if tool calls are pending */}
                        {msg.toolCalls && msg.toolCalls.length > 0 && (
                          <div className="mt-4 p-3 bg-muted/60 border border-border/80 rounded-xl space-y-3">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="w-4 h-4 text-marmot-orange shrink-0 mt-0.5" />
                              <div className="space-y-2 flex-1">
                                <p className="font-extrabold text-foreground text-[10px] uppercase tracking-wider text-left">
                                  Action Confirmation Required ({msg.toolCalls.length} actions):
                                </p>
                                <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin text-left">
                                  {msg.toolCalls.map((tc: any, i: number) => (
                                    <div key={i} className="border-b border-border/40 pb-2 mb-2 last:border-0 last:pb-0 last:mb-0">
                                      <p className="text-[11px] text-muted-foreground font-semibold leading-normal">
                                        Action #{i+1}: <strong className="text-foreground">{tc.name.replace("_", " ")}</strong>
                                      </p>
                                      <div className="bg-card/50 border border-border/60 p-1.5 rounded-lg font-mono text-[9px] text-muted-foreground max-h-24 overflow-y-auto scrollbar-thin">
                                        {JSON.stringify(tc.args, null, 2)}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleConfirmAction(msg.toolCalls)}
                                className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold py-1.5 rounded-lg text-[10px] uppercase tracking-wider transition-all cursor-pointer shadow-sm"
                              >
                                Confirm All
                              </button>
                              <button
                                onClick={() => handleCancelAction(msg.toolCalls)}
                                className="flex-1 bg-card hover:bg-muted border border-border text-muted-foreground hover:text-foreground font-semibold py-1.5 rounded-lg text-[10px] uppercase tracking-wider transition-all cursor-pointer"
                              >
                                Reject All
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Loading indicator */}
                {isChatLoading && (
                  <div className="flex flex-col items-start space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-1">AI Agent</span>
                    <div className="p-3 bg-card border border-border rounded-2xl rounded-tl-none shadow-sm flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-marmot-orange" />
                      <span className="text-xs text-muted-foreground animate-pulse font-medium">Analyzing snapshot context...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(inputMessage);
                }}
                className="p-3 border-t border-border bg-card flex gap-2 items-center shrink-0"
              >
                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  disabled={isChatLoading || !!(pendingToolCalls && pendingToolCalls.length > 0)}
                  placeholder={(pendingToolCalls && pendingToolCalls.length > 0) ? "Please confirm or reject pending actions..." : "Ask AI Agent regarding the project..."}
                  className="flex-1 bg-muted/40 border border-border rounded-xl px-3 py-2 text-xs focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all placeholder-muted-foreground/60 text-foreground"
                />
                <button
                  type="submit"
                  disabled={isChatLoading || !!(pendingToolCalls && pendingToolCalls.length > 0) || !inputMessage.trim()}
                  className="p-2 rounded-xl bg-marmot-orange hover:bg-marmot-orange/95 text-white disabled:opacity-50 transition-all cursor-pointer shadow-sm shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Button */}
        <button
          onClick={() => setShowAgentChat(!showAgentChat)}
          className="w-14 h-14 bg-gradient-to-r from-marmot-orange to-amber-500 hover:from-marmot-orange/90 hover:to-amber-500/90 text-white rounded-full flex items-center justify-center shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-300 relative group cursor-pointer border border-white/20"
          title="Project AI Agent"
        >
          {showAgentChat ? (
            <X className="w-6 h-6 stroke-[2.5]" />
          ) : (
            <div className="relative w-full h-full flex items-center justify-center">
              <div className="absolute inset-0 bg-gradient-to-r from-marmot-orange to-amber-500 rounded-full blur-xs opacity-50 group-hover:opacity-75 transition-opacity"></div>
              <Bot className="w-6 h-6 stroke-[2.5] relative z-10 animate-pulse" />
            </div>
          )}
        </button>
      </div>
    </div>
  );
}
