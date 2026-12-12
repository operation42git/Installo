import { useTranslations } from "next-intl";
import { CalendarCheck, CircleCheck, Hourglass, Pencil, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ProjectStatus } from "@/db/schema";

const MAP = {
  draft: { v: "neutral", I: Pencil },
  review: { v: "warning", I: Hourglass },
  sent: { v: "info", I: Send },
  chosen: { v: "ok", I: CircleCheck },
  scheduled: { v: "ok", I: CalendarCheck },
} as const;

export function StatusBadge({ status }: { status: ProjectStatus }) {
  const t = useTranslations("status");
  const { v, I } = MAP[status];
  return (
    <Badge variant={v}>
      <I className="size-3" />
      {t(status)}
    </Badge>
  );
}
