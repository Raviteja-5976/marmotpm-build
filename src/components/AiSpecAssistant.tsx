"use client";

import React, { useState } from "react";
import { Sparkles, Loader2, Plus } from "lucide-react";
import { generateCompletionSuggestionsAction } from "@/app/actions/planner";

interface AiSpecAssistantProps {
  projectId: string;
  itemId: string;
  itemType: "milestone" | "task" | "subtask";
  onConfirm: (points: string[]) => Promise<void> | void;
}

export default function AiSpecAssistant({
  projectId,
  itemId,
  itemType,
  onConfirm
}: AiSpecAssistantProps) {
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false);
  const [suggestionsStep, setSuggestionsStep] = useState(0);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [suggestionsList, setSuggestionsList] = useState<string[]>([]);
  const [selectedSuggestions, setSelectedSuggestions] = useState<Record<number, boolean>>({});
  const [editedSuggestions, setEditedSuggestions] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetSuggestionsState = () => {
    setSuggestionsList([]);
    setSelectedSuggestions({});
    setEditedSuggestions({});
    setSuggestionsError("");
    setIsGeneratingSuggestions(false);
    setSuggestionsStep(0);
  };

  const handleGetSuggestions = async () => {
    setIsGeneratingSuggestions(true);
    setSuggestionsError("");
    setSuggestionsList([]);
    setSuggestionsStep(0);

    const steps = [
      "Gathering project snapshot...",
      "Planner generating technical specs...",
      "Verifier auditing specs...",
      "Finalizing suggestions..."
    ];

    const stepInterval = setInterval(() => {
      setSuggestionsStep(prev => {
        if (prev < steps.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, 2500);

    try {
      const res = await generateCompletionSuggestionsAction(projectId, itemId, itemType);
      clearInterval(stepInterval);
      if (res.error) {
        setSuggestionsError(res.error);
        setIsGeneratingSuggestions(false);
      } else if (res.suggestions) {
        setSuggestionsList(res.suggestions);
        const initialSelected: Record<number, boolean> = {};
        const initialEdited: Record<number, string> = {};
        res.suggestions.forEach((s, idx) => {
          initialSelected[idx] = true;
          initialEdited[idx] = s;
        });
        setSelectedSuggestions(initialSelected);
        setEditedSuggestions(initialEdited);
        setIsGeneratingSuggestions(false);
      }
    } catch {
      clearInterval(stepInterval);
      setSuggestionsError("An unexpected error occurred during suggestion generation.");
      setIsGeneratingSuggestions(false);
    }
  };

  const handleAddSuggestions = async () => {
    const pointsToAppend = Object.keys(selectedSuggestions)
      .filter(key => selectedSuggestions[Number(key)])
      .map(key => editedSuggestions[Number(key)]?.trim())
      .filter(val => !!val);

    if (pointsToAppend.length === 0) {
      setSuggestionsError("Please select at least one suggestion.");
      return;
    }

    setIsSubmitting(true);
    setSuggestionsError("");

    try {
      await onConfirm(pointsToAppend);
      resetSuggestionsState();
    } catch (err) {
      setSuggestionsError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-card/45 backdrop-blur-lg border border-border rounded-2xl p-5 space-y-4 shadow-sm relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-marmot-orange to-amber-500"></div>
      
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4.5 h-4.5 text-marmot-orange" />
          <h4 className="text-xs font-bold bg-gradient-to-r from-marmot-orange to-amber-500 bg-clip-text text-transparent uppercase tracking-wider">
            AI Specification Assistant
          </h4>
        </div>
        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
          Cooperative Agent Loop
        </span>
      </div>

      {suggestionsList.length === 0 && !isGeneratingSuggestions && (
        <div className="space-y-3">
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Generate verified implementation specification points tailored to your software type, feature set, and completed tasks.
          </p>
          <button
            type="button"
            onClick={handleGetSuggestions}
            className="flex items-center justify-center gap-2 bg-gradient-to-r from-marmot-orange to-amber-500 hover:from-marmot-orange/90 hover:to-amber-500/90 text-white w-full py-2.5 rounded-xl font-bold tracking-wide transition-all shadow-sm cursor-pointer text-xs"
          >
            <Sparkles className="w-3.5 h-3.5 fill-white" />
            Get AI Spec suggestions
          </button>
        </div>
      )}

      {isGeneratingSuggestions && (
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-marmot-orange" />
            <span>AI Loop Collaboration...</span>
          </div>
          <div className="space-y-2 bg-muted/20 border border-border p-3.5 rounded-xl text-[11px]">
            {["Gathering project snapshot...", "Planner generating technical specs...", "Verifier auditing specs...", "Finalizing suggestions..."].map((step, idx) => {
              const isActive = idx === suggestionsStep;
              const isDone = idx < suggestionsStep;
              return (
                <div key={idx} className="flex items-center gap-2">
                  {isDone ? (
                    <span className="text-emerald-500 font-bold">✓</span>
                  ) : isActive ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-marmot-orange" />
                  ) : (
                    <span className="text-muted-foreground/30">•</span>
                  )}
                  <span className={isActive ? "text-foreground font-semibold" : isDone ? "text-muted-foreground line-through" : "text-muted-foreground/45"}>
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {suggestionsError && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-[11px] font-semibold">
          {suggestionsError}
        </div>
      )}

      {suggestionsList.length > 0 && !isGeneratingSuggestions && (
        <div className="space-y-4">
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Check the options you want to include, edit them in-place as needed, and click save to directly append them to the description:
          </p>
          
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1 scrollbar-thin">
            {suggestionsList.map((_, idx) => (
              <div key={idx} className="flex items-start gap-2.5 p-2 bg-muted/10 border border-border/60 rounded-xl hover:bg-muted/20 transition-colors">
                <input
                  type="checkbox"
                  checked={!!selectedSuggestions[idx]}
                  onChange={(e) => setSelectedSuggestions(prev => ({ ...prev, [idx]: e.target.checked }))}
                  className="mt-1.5 h-3.5 w-3.5 rounded border-border text-marmot-orange focus:ring-marmot-orange cursor-pointer accent-marmot-orange"
                />
                <textarea
                  value={editedSuggestions[idx] || ""}
                  onChange={(e) => setEditedSuggestions(prev => ({ ...prev, [idx]: e.target.value }))}
                  rows={2}
                  className="flex-1 w-full px-2 py-1 text-xs bg-card border border-border focus-visible:ring-1 focus-visible:ring-marmot-orange focus-visible:border-marmot-orange outline-none rounded-lg text-foreground resize-none"
                />
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2 border-t border-border/40">
            <button
              type="button"
              onClick={resetSuggestionsState}
              className="px-4 py-2 border border-border hover:bg-muted rounded-xl transition-all text-xs font-bold text-foreground cursor-pointer flex-1"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddSuggestions}
              disabled={isSubmitting}
              className="flex items-center justify-center gap-1 bg-marmot-orange hover:bg-marmot-orange/95 text-white px-4 py-2 rounded-xl font-bold transition-all text-xs flex-[2] cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  Add Selected points
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
