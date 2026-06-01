import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import Image from "next/image";
import Link from "next/link";
import { LayoutDashboard, Compass, PlusCircle, Settings, CreditCard, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import SidebarUser from "@/components/SidebarUser";

export const metadata = {
  title: "Profile | MarmotPM",
  description: "Manage your MarmotPM profile and billing.",
};

export default async function ProfilePage() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (!user || error) {
    redirect("/login");
  }

  // Fetch subscription
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("plan, current_period_end")
    .eq("user_id", user.id)
    .single();

  // Fetch user credits
  const { data: credits } = await supabase
    .from("user_credits")
    .select("subscription_credits, purchased_credits")
    .eq("user_id", user.id)
    .single();

  // Fetch last payment
  const { data: payments } = await supabase
    .from("payments")
    .select("amount, created_at, currency")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1);
    
  const lastPayment = payments && payments.length > 0 ? payments[0] : null;

  const isFreeTier = !subscription || subscription.plan === "free";
  const remainingCredits = (credits?.subscription_credits || 0) + (credits?.purchased_credits || 0);

  // Format date
  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const displayName = user.user_metadata?.name || user.email;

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
            <Link href="/projects" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-colors">
              <LayoutDashboard className="w-5 h-5" />
              My Projects
            </Link>
            <Link href="#" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-xl transition-colors">
              <Compass className="w-5 h-5" />
              Explore Projects
            </Link>
            <Link href="/projects" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-marmot-orange bg-marmot-orange/10 hover:bg-marmot-orange/20 rounded-xl transition-colors border border-marmot-orange/20 mt-4 shadow-sm">
              <PlusCircle className="w-5 h-5" />
              Create Project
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
         <div className="max-w-4xl mx-auto space-y-8">
            <div>
              <h1 className="text-3xl md:text-4xl font-heading font-bold text-foreground">Profile Overview</h1>
              <p className="text-muted-foreground mt-2 text-lg">Manage your account settings, subscription, and credits.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Account Details Card */}
              <div className="bg-card/80 backdrop-blur-md border border-border rounded-3xl p-8 shadow-sm flex flex-col hover:shadow-md transition-shadow">
                <h2 className="text-xl font-heading font-semibold text-foreground mb-6 flex items-center gap-2">
                   <Settings className="w-6 h-6 text-marmot-orange" />
                   Account Details
                </h2>
                
                <div className="space-y-6 flex-1">
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Name</label>
                    <p className="text-lg font-medium text-foreground mt-1">{displayName}</p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Email Address</label>
                    <p className="text-lg font-medium text-foreground mt-1">{user.email}</p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">User ID</label>
                    <p className="text-xs font-mono text-muted-foreground mt-2 bg-muted/50 p-3 rounded-xl border border-border/50 truncate">
                      {user.id}
                    </p>
                  </div>
                </div>
              </div>

              {/* Subscription Card */}
              <div className="bg-card/80 backdrop-blur-md border border-border rounded-3xl p-8 shadow-sm flex flex-col relative overflow-hidden hover:shadow-md transition-shadow">
                {isFreeTier && (
                   <div className="absolute top-0 right-0 w-32 h-32 bg-marmot-orange/5 rounded-bl-full z-0 pointer-events-none" />
                )}
                <h2 className="text-xl font-heading font-semibold text-foreground mb-6 flex items-center gap-2 relative z-10">
                   <CreditCard className="w-6 h-6 text-marmot-orange" />
                   Subscription & Billing
                </h2>
                
                <div className="space-y-6 flex-1 relative z-10">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Current Plan</label>
                      <p className="text-2xl font-bold text-foreground capitalize mt-1 flex items-center gap-2 font-heading">
                        {subscription?.plan || 'Free'} Plan
                        {!isFreeTier && <span className="bg-marmot-orange/20 text-marmot-orange text-[10px] px-3 py-1 rounded-full uppercase tracking-wider font-sans font-bold">Active</span>}
                      </p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-6 pt-4 border-t border-border/50">
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Plan Expiry</label>
                      <p className="text-base font-medium text-foreground mt-1">
                        {isFreeTier ? "Never" : formatDate(subscription?.current_period_end)}
                      </p>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Last Payment</label>
                      <p className="text-base font-medium text-foreground mt-1">
                        {lastPayment ? `${lastPayment.currency === 'inr' ? '₹' : '$'}${lastPayment.amount} on ${formatDate(lastPayment.created_at)}` : "None"}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2">
                     <div className="flex items-center justify-between mb-3">
                       <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Available Credits</label>
                       <span className="text-2xl font-heading font-bold text-marmot-orange">{remainingCredits}</span>
                     </div>
                     <div className="w-full bg-muted rounded-full h-3 overflow-hidden border border-border/50">
                        <div className="bg-gradient-to-r from-marmot-orange to-amber-400 h-full rounded-full transition-all duration-1000 ease-out" style={{ width: `${Math.min(100, (remainingCredits / 500) * 100)}%` }} />
                     </div>
                     <p className="text-xs text-muted-foreground mt-3">Credits are used for AI generations and advanced features.</p>
                  </div>
                </div>

                {isFreeTier && (
                  <div className="mt-8 flex items-center gap-4 pt-6 border-t border-border relative z-10">
                    <Link href="/pricing" className="flex-1">
                      <Button className="w-full py-6 rounded-xl font-semibold bg-marmot-orange hover:bg-marmot-orange/90 text-white shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all">
                        Upgrade Plan
                      </Button>
                    </Link>
                    <Link href="/pricing" className="flex-1">
                      <Button variant="outline" className="w-full py-6 rounded-xl font-semibold border-border hover:bg-muted text-foreground transition-all">
                        Buy Credits
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            </div>
         </div>
      </main>
    </div>
  );
}
