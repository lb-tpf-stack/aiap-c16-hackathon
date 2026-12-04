"use client"

import type { AuthChangeEvent, Session } from "@supabase/supabase-js"
import { useEffect } from "react"
import { useTheme } from "next-themes"

import { THEMES } from "@/lib/themes"
import { getSupabaseBrowser } from "@/lib/supabase/client"

/** Key in the Supabase user's metadata that holds the colour theme chosen on the Profile page. */
export const THEME_PREF_KEY = "preferred_theme"

const SYNCED_KEY = "proddle-theme-synced-user"

export function isThemeId(v: unknown): v is (typeof THEMES)[number]["id"] {
  return typeof v === "string" && THEMES.some((t) => t.id === v)
}

/**
 * Applies the person's saved colour theme when they sign in, so the preference follows them
 * to a new browser. The top-right switch still changes the theme for the current browser only.
 */
export function ThemeSync() {
  const { setTheme } = useTheme()
  useEffect(() => {
    const {
      data: { subscription },
    } = getSupabaseBrowser().auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      // Signed out (here, or by the server sign-out route before this page loaded).
      if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) {
        localStorage.removeItem(SYNCED_KEY)
        return
      }
      // Supabase can repeat SIGNED_IN (for example when the tab regains focus), so apply the
      // saved theme once per sign-in and leave any later switch choice alone.
      if (event !== "SIGNED_IN" || !session || localStorage.getItem(SYNCED_KEY) === session.user.id) return
      localStorage.setItem(SYNCED_KEY, session.user.id)
      const pref = session.user.user_metadata?.[THEME_PREF_KEY]
      if (isThemeId(pref)) setTheme(pref)
    })
    return () => subscription.unsubscribe()
  }, [setTheme])
  return null
}
