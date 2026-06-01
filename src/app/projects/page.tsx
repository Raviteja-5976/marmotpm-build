import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import Image from "next/image";
import Link from "next/link";
import { LayoutDashboard, Compass, Settings, ChevronRight, FolderGit2, ExternalLink, Globe, Lock } from "lucide-react";
import CreateProjectModal from "./CreateProjectModal";
import OpenProjectModalButton from "./OpenProjectModalButton";
import SidebarUser from "@/components/SidebarUser";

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
  updated_at: string | null;
}

export const metadata = {
  title: "My Projects | MarmotPM",
  description: "Manage your MarmotPM projects.",
};

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (!user || error) {
    redirect("/login");
  }

  // Fetch subscription for the sidebar
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("plan")
    .eq("user_id", user.id)
    .single();

  const isFreeTier = !subscription || subscription.plan === "free";
  const displayName = user.user_metadata?.name || user.email;

  // Create admin client using the service role key to bypass the infinite recursion RLS policies
  const supabaseAdmin = createSupabaseClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Fetch user projects using the admin client to bypass the RLS infinite recursion policy bug
  const { data: projects } = await supabaseAdmin
    .from("projects")
    .select("*")
    .eq("created_by", user.id)
    .order("created_at", { ascending: false });

  // Format date
  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-background transition-colors duration-500 relative flex overflow-hidden">
      {/* Grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none z-0"></div>

      {/* Sidebar */}
      <aside className="w-64 border-r border-border bg-card/80 backdrop-blur-md flex flex-col h-screen sticky top-0 z-10 shrink-0 shadow-sm">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-2 group mb-8">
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

          <nav className="space-y-2">
            <Link href="/projects" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-marmot-orange bg-marmot-orange/10 rounded-xl transition-colors shadow-sm">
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
                <span className="flex items-center gap-2">
                  Upgrade Pro
                </span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            )}
          </nav>
        </div>

        <div className="mt-auto p-4 border-t border-border bg-card/90 backdrop-blur-md">
          <SidebarUser displayName={displayName} />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-8 md:p-12 z-10 relative">
         <div className="max-w-5xl mx-auto space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl md:text-4xl font-heading font-bold text-foreground">My Projects</h1>
                <p className="text-muted-foreground mt-2 text-lg">Manage and oversee your projects.</p>
              </div>
              <CreateProjectModal />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {!projects || projects.length === 0 ? (
                <div className="col-span-full bg-card/80 backdrop-blur-md border border-border rounded-3xl p-12 shadow-sm flex flex-col items-center justify-center text-center">
                  <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                    <FolderGit2 className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="text-xl font-heading font-semibold text-foreground mb-2">No projects yet</h3>
                  <p className="text-muted-foreground max-w-md mb-6">Create your first project to start managing tasks and collaborating with your team.</p>
                  <OpenProjectModalButton />
                </div>
              ) : (
                projects.map((project: Project) => (
                  <Link href={`/projects/${project.id}`} key={project.id} className="group flex flex-col bg-card/80 backdrop-blur-md border border-border rounded-3xl p-6 shadow-sm hover:shadow-md hover:border-marmot-orange/50 transition-all duration-300">
                    <div className="flex items-start justify-between mb-4">
                      <div className="p-3 bg-marmot-orange/10 rounded-2xl text-marmot-orange group-hover:bg-marmot-orange group-hover:text-white transition-colors duration-300">
                        <FolderGit2 className="w-6 h-6" />
                      </div>
                      <div className="flex flex-wrap gap-1.5 justify-end max-w-[70%]">
                        {project.type && (
                          <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${
                            project.type === "WebApp" ? "bg-sky-500/5 border-sky-500/20 text-sky-500" :
                            project.type === "AIML Project" ? "bg-violet-500/5 border-violet-500/20 text-violet-500" :
                            project.type === "Automation" ? "bg-teal-500/5 border-teal-500/20 text-teal-500" :
                            project.type === "System Software" ? "bg-zinc-500/5 border-zinc-500/20 text-zinc-500" :
                            project.type === "Mobile Application" ? "bg-rose-500/5 border-rose-500/20 text-rose-500" :
                            "bg-amber-500/5 border-amber-500/20 text-amber-500"
                          }`}>
                            {project.type === "WebApp" ? "Web App" :
                             project.type === "AIML Project" ? "AI / ML" :
                             project.type === "Mobile Application" ? "Mobile App" :
                             project.type === "System Software" ? "System" :
                             project.type}
                          </span>
                        )}
                        {project.purpose && (
                          <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border bg-marmot-orange/5 border-marmot-orange/20 text-marmot-orange">
                            {project.purpose === "personal project" ? "Personal" :
                             project.purpose === "Hackthon Project" ? "Hackathon" :
                             project.purpose === "Client Project" ? "Client" :
                             project.purpose === "Internal Project" ? "Internal" :
                             project.purpose === "Freelancing Project" ? "Freelance" :
                             project.purpose === "OpenSource" ? "Open Source" :
                             project.purpose}
                          </span>
                        )}
                        {project.is_public ? (
                           <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-emerald-500/5 border border-emerald-500/20 text-emerald-500 px-2 py-0.5 rounded-md">
                             <Globe className="w-2.5 h-2.5" /> Public
                           </span>
                        ) : (
                           <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-muted border border-border text-muted-foreground px-2 py-0.5 rounded-md">
                             <Lock className="w-2.5 h-2.5" /> Private
                           </span>
                        )}
                      </div>
                    </div>
                    
                    <h3 className="text-xl font-heading font-bold text-foreground mb-2 line-clamp-1 group-hover:text-marmot-orange transition-colors">
                      {project.name}
                    </h3>
                    
                    <p className="text-sm text-muted-foreground line-clamp-2 flex-1 mb-6">
                      {project.description || "No description provided."}
                    </p>
                    
                    <div className="pt-4 border-t border-border/50 flex flex-col gap-3">
                      {project.github_repo_url && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                           <ExternalLink className="w-4 h-4" />
                           <span className="truncate">{
                             (() => {
                               try { return new URL(project.github_repo_url).pathname.slice(1); }
                               catch { return project.github_repo_url; }
                             })()
                           }</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Created</span>
                        <span>{formatDate(project.created_at)}</span>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
         </div>
      </main>
    </div>
  );
}
