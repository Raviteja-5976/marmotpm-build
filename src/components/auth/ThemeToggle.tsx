'use client'

import React, { useState, useEffect } from 'react'
import { Sun, Moon } from 'lucide-react'

export default function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setMounted(true)
      if (document.documentElement.classList.contains('dark')) {
        setTheme('dark')
      } else {
        setTheme('light')
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [])

  useEffect(() => {
    if (!mounted) return
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
      localStorage.setItem('theme', 'dark')
    } else {
      root.classList.remove('dark')
      localStorage.setItem('theme', 'light')
    }
  }, [theme, mounted])

  return (
    <button
      onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
      className="p-2.5 rounded-full bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground transition-all duration-300 shadow-sm border border-border/50"
      aria-label="Toggle theme"
    >
      {mounted && theme === 'light' ? <Moon className="w-5 h-5" /> : (mounted ? <Sun className="w-5 h-5" /> : <div className="w-5 h-5" />)}
    </button>
  )
}
