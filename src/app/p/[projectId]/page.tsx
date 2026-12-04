import { Suspense } from "react"

import { Overview } from "@/components/project/overview"

export default function OverviewPage() {
  return (
    <Suspense>
      <Overview />
    </Suspense>
  )
}
