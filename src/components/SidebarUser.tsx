'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import ThemeToggle from '@/components/auth/ThemeToggle'
import { LogOut } from 'lucide-react'
import { signOutAction } from '@/app/auth/actions'
import { useRouter } from 'next/navigation'

export default function SidebarUser({ displayName }: { displayName: string }) {
  const [showConfirm, setShowConfirm] = useState(false)
  const [mounted, setMounted] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const timer = setTimeout(() => {
      setMounted(true)
    }, 0);
    return () => clearTimeout(timer);
  }, [])

  const handleLogout = async () => {
    await signOutAction()
    router.push('/login')
  }

  return (
    <>
      <div className="flex items-center justify-between gap-1 w-full">
        <div className="flex items-center gap-2 overflow-hidden flex-1">
          <div className="w-8 h-8 bg-marmot-orange text-white rounded-full flex shrink-0 items-center justify-center font-bold text-xs shadow-sm">
            {displayName?.charAt(0).toUpperCase() || 'U'}
          </div>
          <p className="text-sm font-medium text-foreground truncate">{displayName}</p>
        </div>
        
        <div className="flex items-center gap-1 shrink-0">
          <div className="scale-90 origin-right">
            <ThemeToggle />
          </div>
          <button 
            onClick={() => setShowConfirm(true)}
            className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors rounded-lg" 
            title="Logout"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      {showConfirm && mounted && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-xl shadow-lg w-full max-w-sm p-6 animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-semibold text-foreground mb-2">Confirm Logout</h3>
            <p className="text-sm text-muted-foreground mb-6">Are you sure you want to sign out of your account?</p>
            <div className="flex items-center justify-end gap-3">
              <button 
                onClick={() => setShowConfirm(false)}
                className="px-4 py-2 text-sm font-medium text-foreground hover:bg-muted rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleLogout}
                className="px-4 py-2 text-sm font-medium bg-destructive text-white rounded-lg hover:bg-destructive/90 transition-colors flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
