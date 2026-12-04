/** The four colour themes offered by the theme switch. Each is a tweakcn theme (light palette). */
export const THEMES = [
  { id: "resolve", label: "ResolveAI", swatch: "oklch(0.2972 0.0398 246.6002)", surface: "oklch(0.9383 0.0042 236.4993)" },
  { id: "nlan", label: "NLAN", swatch: "oklch(0.4284 0.1720 259.7023)", surface: "oklch(0.9500 0.0054 17.2521)" },
  { id: "zen", label: "Zen", swatch: "oklch(0.3012 0 0)", surface: "oklch(0.9195 0.0169 88.0030)" },
  { id: "tokyo", label: "Tokyo Night", swatch: "oklch(0.7190 0.1322 264.2022)", surface: "oklch(0.2263 0.0214 280.4871)" },
] as const

export type ThemeId = (typeof THEMES)[number]["id"]
export const DEFAULT_THEME: ThemeId = "resolve"
export const DARK_THEMES: readonly ThemeId[] = ["tokyo"]
