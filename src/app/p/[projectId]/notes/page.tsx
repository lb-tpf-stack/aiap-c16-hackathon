import type { Metadata } from "next"
import { Suspense } from "react"

import { NotesView } from "@/components/project/notes-view"

export const metadata: Metadata = { title: "NotesBuddy" }
// Reading a long transcript can take a while; give the server action room.
export const maxDuration = 300

export default function NotesPage() {
  return (
    <Suspense>
      <NotesView />
    </Suspense>
  )
}
