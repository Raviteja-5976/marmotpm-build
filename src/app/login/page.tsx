import React from 'react'
import LoginComponent from '@/components/auth/LoginComponent'
import ThemeToggle from '@/components/auth/ThemeToggle'
import Image from 'next/image'
import Link from 'next/link'

export const metadata = {
  title: 'Login to MarmotPM',
  description: 'Secure dual-step authentication into the MarmotPM dashboard.',
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background transition-colors duration-500 overflow-hidden relative">
      {/* Grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none z-0"></div>
      
      {/* Left side: Branding & Visuals */}
      <div className="hidden md:flex flex-col justify-between w-1/2 p-12 bg-muted/30 relative overflow-hidden border-r border-border/50">
        {/* Abstract shapes */}
        <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-secondary-foreground/10 blur-[120px] rounded-full animate-blob pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] bg-secondary/50 blur-[120px] rounded-full animate-blob animation-delay-2000 pointer-events-none dark:bg-secondary/20" />
        
        <div className="relative z-10">
          <Link href="/">
            <div className="flex items-center gap-3 group">
               <div className="relative overflow-hidden rounded-xl bg-white p-1 shadow-sm transition-transform group-hover:scale-105">
                 <Image 
                   src="/logo/marmot-logo.png" 
                   alt="MarmotPM" 
                   width={40} 
                   height={40} 
                   className="object-contain"
                 />
               </div>
               <h1 className="text-2xl font-bold tracking-tight text-foreground font-heading">
                  Marmot<span className="text-secondary-foreground">PM</span>
               </h1>
            </div>
          </Link>
        </div>

        <div className="relative z-10 max-w-md mt-auto mb-auto">
          <h2 className="text-4xl md:text-5xl font-bold text-foreground mb-6 leading-tight tracking-tight">
            Manage your projects with absolute clarity.
          </h2>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Join thousands of teams who rely on MarmotPM to build faster, collaborate better, and ship successfully.
          </p>
        </div>

        <div className="relative z-10 text-sm text-muted-foreground font-medium">
          © {new Date().getFullYear()} MarmotPM. All rights reserved.
        </div>
      </div>

      {/* Right side: Auth Form */}
      <div className="w-full md:w-1/2 flex flex-col items-center justify-center p-6 md:p-8 lg:p-12 relative bg-transparent">
        <div className="absolute top-6 right-6 md:top-8 md:right-8 z-20">
          <ThemeToggle />
        </div>
        
        <div className="md:hidden w-full flex justify-between items-center mb-10 relative z-10">
          <Link href="/">
            <div className="flex items-center gap-3">
               <div className="rounded-lg bg-white p-1 shadow-sm">
                 <Image 
                   src="/logo/marmot-logo.png" 
                   alt="MarmotPM" 
                   width={32} 
                   height={32} 
                 />
               </div>
               <h1 className="text-xl font-bold tracking-tight text-foreground font-heading">
                  Marmot<span className="text-secondary-foreground">PM</span>
               </h1>
            </div>
          </Link>
        </div>

        <div className="w-full max-w-md z-10">
          <LoginComponent />
        </div>
      </div>
    </div>
  )
}
