"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Hourglass, Loader2, MessageSquareWarning, Send, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectStatus } from "@/db/schema";
import { returnQuote, submitForApproval } from "@/server/actions";

/** Installer side of the approval step: hand the quote over, or see that it waits. */
export function SubmitPanel({ projectId, status, disabled }: { projectId: string; status: ProjectStatus; disabled: boolean }) {
  const t = useTranslations("approval");
  const [pending, start] = useTransition();
  if (status === "review") {
    return (
      <Card className="flex flex-col gap-2 p-4">
        <span className="flex items-center gap-2 font-semibold"><Hourglass className="size-4 text-warning" />{t("waitingTitle")}</span>
        <span className="text-sm text-muted-foreground">{t("waitingText")}</span>
      </Card>
    );
  }
  if (status !== "draft") return null;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <span className="font-semibold">{t("submitTitle")}</span>
      <span className="text-sm text-muted-foreground">{t("submitText")}</span>
      <Button size="lg" disabled={disabled || pending} onClick={() => start(() => submitForApproval(projectId))}>
        {pending ? <Loader2 className="animate-spin" /> : <Send />}{t("submit")}
      </Button>
      {disabled && <span className="text-xs text-muted-foreground">{t("submitEmpty")}</span>}
    </Card>
  );
}

/** Approver side: send the quote back to the installer with a note. */
export function ReturnButton({ projectId }: { projectId: string }) {
  const t = useTranslations("approval");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><Undo2 />{t("return")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("return")}</DialogTitle>
            <DialogDescription>{t("returnHint")}</DialogDescription>
          </DialogHeader>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("returnPh")} rows={3} />
          <Button disabled={pending} onClick={() => start(async () => { await returnQuote(projectId, note); setOpen(false); })}>
            {pending ? <Loader2 className="animate-spin" /> : <Undo2 />}{t("returnSend")}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Shown on a draft that an approver sent back. */
export function ReturnedNote({ note }: { note: string }) {
  const t = useTranslations("approval");
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
      <MessageSquareWarning className="mt-0.5 size-4 shrink-0 text-warning" />
      <span className="flex-1"><b className="font-medium">{t("returned")}</b> {note}</span>
    </div>
  );
}
