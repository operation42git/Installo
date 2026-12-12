"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Plus, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addTechnician, removeTechnician } from "@/server/actions";

/** Settings section listing the installation crew used by scheduling. */
export function CrewCard({ techs }: { techs: { id: string; name: string; isSelf: boolean }[] }) {
  const t = useTranslations("settings");
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const add = () => {
    const n = name.trim();
    if (!n) return;
    start(async () => { await addTechnician(n); setName(""); });
  };
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-sm font-semibold">{t("crew")}</h2>
        <p className="text-xs text-muted-foreground">{t("crewHint")}</p>
      </div>
      <ul className="divide-y rounded-md border">
        {techs.map((x) => (
          <li key={x.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <UserRound className="size-4 text-zinc-400" />
            <span className="flex-1">{x.name}{x.isSelf && <span className="text-muted-foreground"> ({t("me")})</span>}</span>
            {!x.isSelf && (
              <Button size="icon" variant="ghost" aria-label="remove" disabled={pending} onClick={() => start(() => removeTechnician(x.id))}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("techPh")} />
        <Button type="submit" variant="outline" disabled={pending || !name.trim()}><Plus />{t("addTech")}</Button>
      </form>
    </Card>
  );
}
