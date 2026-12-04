"use client"

import { SunMoonIcon } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/** Fixed top-right light/dark switch shown on every page. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const next = resolvedTheme === "dark" ? "light" : "dark"
  return (
    <div className="fixed top-2 right-3 z-50">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              data-testid="theme-toggle"
              aria-label={`Switch to ${next} mode`}
              onClick={() => setTheme(next)}
              className="rounded-full bg-background/80 backdrop-blur"
            />
          }
        >
          <SunMoonIcon />
        </TooltipTrigger>
        <TooltipContent side="bottom">Switch to {next} mode</TooltipContent>
      </Tooltip>
    </div>
  )
}
