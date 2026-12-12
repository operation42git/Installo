"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ChevronRight, Copy, Eye, FileDown, Loader2, Mail, MessageCircle, Phone, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ProjectStatus } from "@/db/schema";
import { sendQuote } from "@/server/actions";

type Via = "whatsapp" | "email" | "sms" | "copy";

export function SendPanel({ projectId, status, disabled, customer, shareToken }: {
  projectId: string; status: ProjectStatus; disabled: boolean;
  customer: { name: string; phone: string; email: string }; shareToken: string | null;
}) {
  const t = useTranslations("quote");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);

  const send = (via: Via) => start(async () => {
    const res = await sendQuote(projectId, via);
    const url = `${window.location.origin}/p/${res.shareToken}`;
    const msg = t("message", { url });
    const phone = customer.phone.replace(/[^\d+]/g, "").replace(/^0/, "+385");
    if (via === "whatsapp") window.open(`https://wa.me/${phone.replace("+", "")}?text=${encodeURIComponent(msg)}`, "_blank");
    if (via === "sms") window.location.href = `sms:${phone}?&body=${encodeURIComponent(msg)}`;
    if (via === "email") window.location.href = `mailto:${customer.email}?subject=${encodeURIComponent(res.quoteNumber)}&body=${encodeURIComponent(msg)}`;
    if (via === "copy") { await navigator.clipboard?.writeText(url).catch(() => {}); setNote(t("copied")); }
    setOpen(false);
  });

  const options: { via: Via; icon: typeof Mail; sub: string; show: boolean }[] = [
    { via: "whatsapp", icon: MessageCircle, sub: customer.phone, show: !!customer.phone },
    { via: "email", icon: Mail, sub: customer.email, show: !!customer.email },
    { via: "sms", icon: Phone, sub: customer.phone, show: !!customer.phone },
    { via: "copy", icon: Copy, sub: shareToken ? `/p/${shareToken}` : "", show: true },
  ];

  return (
    <Card className="flex flex-col gap-3 p-4">
      <span className="font-semibold">{t("send")}</span>
      <span className="text-sm text-muted-foreground">{[customer.name, customer.phone].filter(Boolean).join(" · ") || "—"}</span>
      <Button size="lg" onClick={() => setOpen(true)} disabled={disabled || pending}>
        {pending ? <Loader2 className="animate-spin" /> : <Send />}{status === "review" ? t("approveSend") : status === "draft" ? t("sendNow") : t("resend")}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        {shareToken ? (
          <Button asChild variant="outline"><Link href={`/p/${shareToken}`} target="_blank"><Eye />{t("preview")}</Link></Button>
        ) : (
          <Button variant="outline" disabled><Eye />{t("preview")}</Button>
        )}
        <Button asChild variant="outline"><a href={`/projekti/${projectId}/ponuda/pdf`} target="_blank" rel="noreferrer"><FileDown />{t("pdfDownload")}</a></Button>
      </div>
      {note && <span className="text-xs text-success">{note}</span>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("sendNow")}</DialogTitle>
            <DialogDescription>{t("sendHint")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {options.filter((o) => o.show).map(({ via, icon: Icon, sub }) => (
              <button key={via} type="button" disabled={pending} onClick={() => send(via)} className="flex min-h-14 items-center gap-3 rounded-lg border bg-white px-3 text-left hover:bg-zinc-50">
                <span className="flex size-9 items-center justify-center rounded-md bg-zinc-100"><Icon className="size-4" /></span>
                <span className="flex flex-1 flex-col leading-tight"><span className="text-sm font-medium">{t(`via.${via}`)}</span><span className="text-xs text-muted-foreground">{sub}</span></span>
                <ChevronRight className="size-4 text-zinc-400" />
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
