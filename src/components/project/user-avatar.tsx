import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"

const COLORS = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5"]

export function initials(name: string) {
  return name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("")
}

export function UserAvatar({ name, className }: { name: string; className?: string }) {
  const color = COLORS[Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length]
  return (
    <Avatar className={cn("size-6", className)}>
      <AvatarFallback className={cn("text-[10px] font-semibold text-white", color)}>{initials(name)}</AvatarFallback>
    </Avatar>
  )
}
