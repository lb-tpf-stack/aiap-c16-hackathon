import type { Metadata } from "next"

import { MembersView } from "@/components/project/members-view"

export const metadata: Metadata = { title: "Members & Roles" }

export default function MembersPage() {
  return <MembersView />
}
