import type { Metadata } from "next"
import { Suspense } from "react"

import { BlockedItems } from "@/components/project/views"

export const metadata: Metadata = { title: "Blocked Items" }

export default function BlockedPage() {
  return (
    <Suspense>
      <BlockedItems />
    </Suspense>
  )
}
