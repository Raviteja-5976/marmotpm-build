"use client";

import { PlusCircle } from "lucide-react";

export default function OpenProjectModalButton() {
  return (
    <button
      onClick={() => window.dispatchEvent(new Event("open-create-project-modal"))}
      className="flex items-center gap-2 bg-marmot-orange hover:bg-marmot-orange/90 text-white rounded-xl shadow-md transition-all hover:shadow-lg hover:-translate-y-0.5 px-4 py-2 text-sm font-medium"
    >
      <PlusCircle className="w-5 h-5" />
      New Project
    </button>
  );
}
