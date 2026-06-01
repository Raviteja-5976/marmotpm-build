"use client";

import { useState } from "react";
import { Sparkles, Loader2, Send, Terminal, AlertCircle } from "lucide-react";

export default function TestAIPage() {
  const [query, setQuery] = useState("Explain quantum computing in one simple sentence.");
  const [provider, setProvider] = useState<"gemini" | "openai" | "claude" | "grok">("gemini");
  const [model, setModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ provider: string; model: string; response: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          provider,
          ...(model ? { model } : {}),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.details || data.error || "Failed to fetch response");
      }
      setResult(data);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 antialiased font-sans">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(120,119,198,0.15),transparent_50%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(56,189,248,0.05),transparent_50%)] pointer-events-none" />

      <div className="relative w-full max-w-2xl bg-slate-900/60 border border-slate-800/80 rounded-2xl p-8 backdrop-blur-xl shadow-2xl z-10">
        {/* Title */}
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
            <Sparkles className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-indigo-200 via-sky-300 to-indigo-200 bg-clip-text text-transparent">
              AI Provider Sandbox
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 font-medium tracking-wide">Test multiple models side-by-side</p>
          </div>
        </div>

        <form onSubmit={handleTest} className="space-y-5">
          {/* Provider Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Select Provider
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(["gemini", "openai", "claude", "grok"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`py-2.5 px-3 rounded-lg border text-sm font-semibold transition-all capitalize cursor-pointer ${
                    provider === p
                      ? "bg-indigo-600/20 border-indigo-500 text-indigo-300 shadow-[0_0_15px_rgba(99,102,241,0.15)]"
                      : "bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Model Override (Optional) */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Model Override (Optional)
            </label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Leave empty for default (e.g. gemini-2.5-flash, gpt-4o)"
              className="w-full bg-slate-950/60 border border-slate-800 focus:border-indigo-500 rounded-lg px-4 py-2.5 text-sm text-slate-200 placeholder-slate-650 outline-none transition-all focus:ring-1 focus:ring-indigo-500/30"
            />
          </div>

          {/* Query input */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Your Prompt
            </label>
            <textarea
              rows={3}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-slate-950/60 border border-slate-800 focus:border-indigo-500 rounded-lg px-4 py-3 text-sm text-slate-200 placeholder-slate-650 outline-none transition-all resize-none focus:ring-1 focus:ring-indigo-500/30"
              required
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white rounded-lg py-3 text-sm font-semibold shadow-lg shadow-indigo-500/10 transition-all disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Querying {provider}...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send Request
              </>
            )}
          </button>
        </form>

        {/* Error Output */}
        {error && (
          <div className="mt-6 p-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-450 text-sm flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
            <div>
              <strong className="font-semibold">Error:</strong> {error}
            </div>
          </div>
        )}

        {/* Success Output */}
        {result && (
          <div className="mt-6 space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-350">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <span>Output Response</span>
              <span className="flex items-center gap-1.5 text-indigo-400 bg-indigo-500/5 px-2.5 py-1 rounded border border-indigo-500/10 font-mono">
                <Terminal className="w-3.5 h-3.5" />
                {result.model}
              </span>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-5 font-mono text-sm leading-relaxed text-slate-300 max-h-80 overflow-y-auto whitespace-pre-wrap shadow-inner scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
              {result.response}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
