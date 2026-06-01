"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PlusCircle, X, Loader2, ArrowRight, ArrowLeft, Check, Sparkles } from "lucide-react";
import { createProject } from "../actions/projects";
import { useRouter } from "next/navigation";

// Define option types
type ProjectType = "WebApp" | "AIML Project" | "Automation" | "System Software" | "Mobile Application" | "Other";
type ProjectPurpose = "personal project" | "Hackthon Project" | "Client Project" | "Internal Project" | "Freelancing Project" | "Research" | "OpenSource" | "Other";

interface OptionItem<T> {
  id: T;
  label: string;
  description: string;
  svg: (isActive: boolean) => React.ReactNode;
}

export default function CreateProjectModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(1);
  const router = useRouter();

  // Form State
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [selectedType, setSelectedType] = useState<ProjectType>("WebApp");
  const [selectedPurpose, setSelectedPurpose] = useState<ProjectPurpose>("personal project");
  const [isPublic, setIsPublic] = useState(false);

  const resetForm = () => {
    setName("");
    setDescription("");
    setGithubRepoUrl("");
    setSelectedType("WebApp");
    setSelectedPurpose("personal project");
    setIsPublic(false);
    setStep(1);
    setError("");
  };

  useEffect(() => {
    const handleOpen = () => {
      setIsOpen(true);
      resetForm();
    };
    window.addEventListener("open-create-project-modal", handleOpen);
    return () => window.removeEventListener("open-create-project-modal", handleOpen);
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Project name is required.");
      setStep(1);
      return;
    }

    setIsLoading(true);
    setError("");

    const formData = new FormData();
    formData.append("name", name);
    formData.append("description", description);
    formData.append("github_repo_url", githubRepoUrl);
    formData.append("type", selectedType);
    formData.append("purpose", selectedPurpose);
    if (isPublic) {
      formData.append("is_public", "on");
    }

    const result = await createProject(formData);
    setIsLoading(false);

    if (result.error) {
      setError(result.error);
    } else {
      setIsOpen(false);
      resetForm();
      router.refresh();
    }
  }

  // Option Definitions with Custom SVGs
  const projectTypes: OptionItem<ProjectType>[] = [
    {
      id: "WebApp",
      label: "Web App",
      description: "SaaS, Dashboards, APIs",
      svg: (active) => (
        <svg className="w-8 h-8 transition-transform duration-300 group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="2" y="3" width="20" height="14" rx="2" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <line x1="8" y1="21" x2="16" y2="21" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/40"} />
          <line x1="12" y1="17" x2="12" y2="21" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/40"} />
          <circle cx="12" cy="10" r="2.5" className={active ? "stroke-marmot-teal fill-marmot-teal/10 animate-pulse" : "stroke-muted-foreground/40"} />
        </svg>
      )
    },
    {
      id: "AIML Project",
      label: "AI / ML",
      description: "LLMs, Agents, Models",
      svg: (active) => (
        <svg className="w-8 h-8 transition-transform duration-300 group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2z" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M12 6v12M6 12h12" className={active ? "stroke-marmot-teal/70" : "stroke-muted-foreground/30"} />
          <circle cx="12" cy="12" r="3" className={active ? "stroke-marmot-orange fill-marmot-orange/20 animate-pulse" : "stroke-muted-foreground/80"} />
          <circle cx="6" cy="12" r="1.2" className={active ? "fill-marmot-teal" : "fill-muted-foreground/60"} />
          <circle cx="18" cy="12" r="1.2" className={active ? "fill-marmot-teal" : "fill-muted-foreground/60"} />
          <circle cx="12" cy="6" r="1.2" className={active ? "fill-marmot-teal" : "fill-muted-foreground/60"} />
          <circle cx="12" cy="18" r="1.2" className={active ? "fill-marmot-teal" : "fill-muted-foreground/60"} />
        </svg>
      )
    },
    {
      id: "Automation",
      label: "Automation",
      description: "Workflows, Bots, Scripts",
      svg: (active) => (
        <svg className="w-8 h-8 transition-transform duration-300 group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="3.5" className={active ? "stroke-marmot-orange fill-marmot-orange/10" : "stroke-muted-foreground/60"} />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/40"} />
        </svg>
      )
    },
    {
      id: "System Software",
      label: "System Soft",
      description: "OS, Runtimes, compilers",
      svg: (active) => (
        <svg className="w-8 h-8 transition-transform duration-300 group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="2" y="3" width="20" height="18" rx="2" ry="2" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M6 8l4 4-4 4" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/50"} />
          <line x1="12" y1="16" x2="18" y2="16" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/40"} />
        </svg>
      )
    },
    {
      id: "Mobile Application",
      label: "Mobile App",
      description: "iOS, Android, Hybrid",
      svg: (active) => (
        <svg className="w-8 h-8 transition-transform duration-300 group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="5" y="2" width="14" height="20" rx="3" ry="3" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <line x1="12" y1="18" x2="12.01" y2="18" strokeWidth="2.5" strokeLinecap="round" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/50"} />
          <line x1="10" y1="2" x2="14" y2="2" className={active ? "stroke-marmot-teal/40" : "stroke-muted-foreground/30"} />
        </svg>
      )
    },
    {
      id: "Other",
      label: "Other",
      description: "Hardware, Custom, etc.",
      svg: (active) => (
        <svg className="w-8 h-8 transition-transform duration-300 group-hover:scale-105" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
        </svg>
      )
    }
  ];

  const projectPurposes: OptionItem<ProjectPurpose>[] = [
    {
      id: "personal project",
      label: "Personal",
      description: "Portfolio & learning",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" className={active ? "stroke-marmot-orange fill-marmot-orange/15" : "stroke-muted-foreground/60"} />
        </svg>
      )
    },
    {
      id: "Hackthon Project",
      label: "Hackathon",
      description: "Quick build & competitive",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.45 1-1 1H4v2h16v-2h-5c-.55 0-1-.45-1-1v-2.34" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/50"} />
          <path d="M12 2a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4 4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" className={active ? "stroke-marmot-orange fill-marmot-orange/10" : "stroke-muted-foreground/70"} />
        </svg>
      )
    },
    {
      id: "Client Project",
      label: "Client",
      description: "Professional delivery",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="2" y="7" width="20" height="14" rx="2" ry="2" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/50"} />
        </svg>
      )
    },
    {
      id: "Internal Project",
      label: "Internal",
      description: "Company tool or process",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="3" y="3" width="18" height="18" rx="2" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M9 3v18M15 3v18M3 9h18M3 15h18" className={active ? "stroke-marmot-teal/40" : "stroke-muted-foreground/30"} />
        </svg>
      )
    },
    {
      id: "Freelancing Project",
      label: "Freelance",
      description: "Gig or custom contract",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="3" y="4" width="18" height="12" rx="2" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M2 20h20M5 16l-3 4M19 16l3 4" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/50"} />
          <circle cx="12" cy="10" r="1.5" className={active ? "stroke-marmot-orange fill-marmot-orange/10" : "stroke-muted-foreground/50"} />
        </svg>
      )
    },
    {
      id: "Research",
      label: "Research",
      description: "Experiment & case study",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M2 22h20M12 2v20M5 12h14" className={active ? "stroke-marmot-teal/30" : "stroke-muted-foreground/20"} />
          <path d="M12 2L5 12M12 2l7 10" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <circle cx="12" cy="12" r="3.5" className={active ? "stroke-marmot-orange fill-marmot-orange/10" : "stroke-muted-foreground/70"} />
        </svg>
      )
    },
    {
      id: "OpenSource",
      label: "Open Source",
      description: "Community-driven code",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M8 14l-2-2 2-2M16 10l2 2-2 2M10 16l4-8" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/50"} />
        </svg>
      )
    },
    {
      id: "Other",
      label: "Other",
      description: "Any other project category",
      svg: (active) => (
        <svg className="w-6 h-6 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="10" className={active ? "stroke-marmot-orange" : "stroke-muted-foreground/60"} />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" className={active ? "stroke-marmot-teal" : "stroke-muted-foreground/75"} />
        </svg>
      )
    }
  ];

  return (
    <>
      <Button 
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-2 bg-marmot-orange hover:bg-marmot-orange/90 text-white rounded-xl shadow-md transition-all hover:shadow-lg hover:-translate-y-0.5 font-semibold tracking-wide cursor-pointer"
      >
        <PlusCircle className="w-5 h-5" />
        New Project
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-2xl rounded-3xl p-8 shadow-2xl relative animate-in fade-in zoom-in-95 duration-250 flex flex-col max-h-[90vh]">
            
            {/* Close Button */}
            <button 
              onClick={() => setIsOpen(false)}
              className="absolute right-6 top-6 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            {/* Stepper Header */}
            <div className="mb-6">
              <div className="flex items-center gap-2.5 mb-1.5">
                <div className="p-1.5 bg-marmot-orange/10 text-marmot-orange rounded-lg">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h2 className="text-2xl font-heading font-extrabold tracking-tight">Create New Project</h2>
              </div>
              <p className="text-xs text-muted-foreground font-medium mb-4">Step {step} of 3</p>
              
              {/* Stepper Progress Bar */}
              <div className="flex gap-2">
                <div className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${step >= 1 ? "bg-marmot-orange" : "bg-muted"}`} />
                <div className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${step >= 2 ? "bg-marmot-orange" : "bg-muted"}`} />
                <div className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${step >= 3 ? "bg-marmot-orange" : "bg-muted"}`} />
              </div>
            </div>
            
            {/* Error message */}
            {error && (
              <div className="mb-4 p-3.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-sm font-medium animate-in slide-in-from-top-2 duration-200">
                {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto pr-1 -mr-1 scrollbar-thin space-y-6">
              
              {/* STEP 1: Core Details */}
              {step === 1 && (
                <div className="space-y-5 py-1 animate-in fade-in slide-in-from-right-3 duration-300">
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Project Name <span className="text-destructive">*</span></Label>
                    <Input 
                      id="name" 
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required 
                      placeholder="e.g. My Awesome Dashboard" 
                      className="rounded-xl bg-muted/30 focus-visible:ring-marmot-orange border-border h-11 text-sm placeholder-muted-foreground/60" 
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="github_repo_url" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">GitHub Repository URL</Label>
                    <div className="relative">
                      <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                        <path d="M9 18c-4.51 2-5-2-7-2" />
                      </svg>
                      <Input 
                        id="github_repo_url" 
                        type="url" 
                        value={githubRepoUrl}
                        onChange={(e) => setGithubRepoUrl(e.target.value)}
                        placeholder="https://github.com/username/repo" 
                        className="rounded-xl bg-muted/30 focus-visible:ring-marmot-orange border-border h-11 pl-10 text-sm placeholder-muted-foreground/60" 
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="description" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Description</Label>
                    <textarea 
                      id="description" 
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="flex w-full rounded-xl border border-border bg-muted/30 px-3.5 py-3 text-sm shadow-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none transition-all min-h-[120px] resize-none"
                      placeholder="Describe what makes this project awesome..."
                    />
                  </div>
                </div>
              )}

              {/* STEP 2: Project Specifications */}
              {step === 2 && (
                <div className="space-y-6 py-1 animate-in fade-in slide-in-from-right-3 duration-300">
                  <div>
                    <Label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Type of Project</Label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {projectTypes.map((t) => {
                        const isActive = selectedType === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedType(t.id)}
                            className={`group flex flex-col items-center justify-center p-4 border rounded-2xl text-center cursor-pointer transition-all duration-300 relative ${
                              isActive
                                ? "border-marmot-orange bg-marmot-orange/10 dark:bg-marmot-orange/5 text-marmot-orange shadow-[0_0_15px_rgba(244,162,97,0.1)]"
                                : "border-border bg-muted/20 hover:bg-muted/40 text-foreground"
                            }`}
                          >
                            {isActive && (
                              <div className="absolute top-2.5 right-2.5 p-0.5 bg-marmot-orange text-white rounded-full">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </div>
                            )}
                            <div className="mb-3.5 text-inherit">
                              {t.svg(isActive)}
                            </div>
                            <span className="text-sm font-bold block mb-0.5">{t.label}</span>
                            <span className="text-[10px] text-muted-foreground leading-tight hidden sm:block max-w-[120px]">{t.description}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: Classification Purpose & Access */}
              {step === 3 && (
                <div className="space-y-6 py-1 animate-in fade-in slide-in-from-right-3 duration-300">
                  <div>
                    <Label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">It is a...</Label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {projectPurposes.map((p) => {
                        const isActive = selectedPurpose === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedPurpose(p.id)}
                            className={`group flex flex-col items-center justify-center p-3.5 border rounded-2xl text-center cursor-pointer transition-all duration-300 relative ${
                              isActive
                                ? "border-marmot-orange bg-marmot-orange/10 dark:bg-marmot-orange/5 text-marmot-orange shadow-[0_0_15px_rgba(244,162,97,0.1)]"
                                : "border-border bg-muted/20 hover:bg-muted/40 text-foreground"
                            }`}
                          >
                            {isActive && (
                              <div className="absolute top-2 right-2 p-0.5 bg-marmot-orange text-white rounded-full">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </div>
                            )}
                            <div className="mb-2.5 text-inherit">
                              {p.svg(isActive)}
                            </div>
                            <span className="text-xs font-bold block truncate max-w-[95%]">{p.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border/80">
                    <Label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Privacy Settings</Label>
                    <div 
                      onClick={() => setIsPublic(!isPublic)}
                      className={`flex items-center justify-between p-4 border rounded-2xl cursor-pointer transition-all duration-200 ${
                        isPublic 
                          ? "border-marmot-teal/40 bg-marmot-teal/5" 
                          : "border-border bg-muted/10 hover:bg-muted/20"
                      }`}
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-bold text-foreground">Make Project Public</span>
                        <span className="text-xs text-muted-foreground">Allow anyone to view this project&apos;s tasks and details.</span>
                      </div>
                      <div className={`w-11 h-6 rounded-full p-1 transition-colors duration-200 ${isPublic ? "bg-marmot-teal" : "bg-muted-foreground/30"}`}>
                        <div className={`w-4 h-4 rounded-full bg-white transition-transform duration-200 ${isPublic ? "translate-x-5" : "translate-x-0"}`} />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* FOOTER ACTIONS */}
              <div className="pt-6 border-t border-border flex items-center justify-between mt-auto">
                <div>
                  {step > 1 && (
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={() => setStep(step - 1)} 
                      className="rounded-xl flex items-center gap-1.5 h-11 px-5 border-border hover:bg-muted/80 cursor-pointer font-semibold text-sm"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back
                    </Button>
                  )}
                </div>

                <div className="flex gap-3">
                  <Button 
                    type="button" 
                    variant="ghost" 
                    onClick={() => setIsOpen(false)} 
                    className="rounded-xl h-11 px-5 hover:bg-muted/80 cursor-pointer font-semibold text-sm"
                  >
                    Cancel
                  </Button>

                  {step < 3 ? (
                    <Button 
                      type="button" 
                      onClick={() => {
                        if (!name.trim()) {
                          setError("Project name is required.");
                          return;
                        }
                        setError("");
                        setStep(step + 1);
                      }}
                      className="bg-marmot-orange hover:bg-marmot-orange/90 text-white rounded-xl flex items-center gap-1.5 h-11 px-6 cursor-pointer font-semibold text-sm shadow-md hover:shadow-lg"
                    >
                      Continue
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button 
                      type="submit" 
                      disabled={isLoading} 
                      className="bg-marmot-orange hover:bg-marmot-orange/90 text-white min-w-[150px] rounded-xl h-11 px-6 cursor-pointer font-bold text-sm shadow-md hover:shadow-lg"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                          Creating...
                        </>
                      ) : (
                        "Create Project"
                      )}
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
