import type { Metadata } from "next"
import { Suspense } from "react"

import { TaskTable } from "@/components/project/task-table"

export const metadata: Metadata = { title: "All Tasks" }

export default function AllTasksPage() {
  return (
    <Suspense>
      <TaskTable />
    </Suspense>
  )
}
