"use client"

import { useMemo } from "react"

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { allTimeZones } from "@/lib/time"

export function TimezoneSelect({ id, value, onChange }: { id?: string; value: string; onChange: (tz: string) => void }) {
  const zones = useMemo(() => {
    const z = allTimeZones()
    return z.includes(value) ? z : [value, ...z]
  }, [value])
  return (
    <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} className="w-full">
      {zones.map((z) => (
        <NativeSelectOption key={z} value={z}>
          {z.replace(/_/g, " ")}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
