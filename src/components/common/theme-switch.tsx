"use client"

import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { cn } from "cn"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { DEFAULT_THEME, THEMES } from "@/lib/themes"

const subscribe = () => () => {}

/** Fixed top-right 4-way switch between the colour themes, shown on every page. */
export function ThemeSwitch() {
  const { theme, setTheme } = useTheme()
  // The stored theme is only known in the browser; render the default on the server.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  const current = mounted ? (theme ?? DEFAULT_THEME) : DEFAULT_THEME
  const index = Math.max(0, THEMES.findIndex((t) => t.id === current))

  return (
    <div className="fixed top-2 right-3 z-40">
      <div
        role="radiogroup"
        aria-label="Colour theme"
        data-testid="theme-switch"
        className="relative grid grid-cols-4 rounded-full border bg-background/85 p-1 shadow-sm backdrop-blur"
      >
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 w-7 rounded-full bg-primary/15 ring-2 ring-primary transition-transform duration-200 ease-out"
          style={{ transform: `translateX(${index * 100}%)` }}
        />
        {THEMES.map((t) => (
          <Tooltip key={t.id}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  role="radio"
                  aria-checked={current === t.id}
                  aria-label={`${t.label} theme`}
                  data-theme-option={t.id}
                  onClick={() => setTheme(t.id)}
                  className="relative z-10 grid size-7 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              }
            >
              <span
                className={cn("size-4 rounded-full border border-black/20")}
                style={{ background: `linear-gradient(135deg, ${t.surface} 50%, ${t.swatch} 50%)` }}
              />
            </TooltipTrigger>
            <TooltipContent side="bottom">{t.label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </div>
  )
}
