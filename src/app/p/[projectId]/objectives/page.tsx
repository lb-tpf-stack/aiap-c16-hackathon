import type { Metadata } from "next"
import { Suspense } from "react"

import { ObjectivesView } from "@/components/project/objectives-view"

export const metadata: Metadata = { title: "Objectives & Alignment" }

export default function ObjectivesPage() {
  return (
    <Suspense>
      <ObjectivesView />
    </Suspense>
  )
}
