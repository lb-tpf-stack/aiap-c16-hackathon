"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/** Asks for the required reason when a task is marked Blocked. */
export function BlockedReasonDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("")
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (reason.trim()) {
              onConfirm(reason.trim())
              setReason("")
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Why is this blocked?</DialogTitle>
            <DialogDescription>Teammates in other time zones will read this before they wake you up.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="blocked_reason">Blocker reason</Label>
            <Textarea id="blocked_reason" required autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={!reason.trim()}>
              Mark Blocked
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
