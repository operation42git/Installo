"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLES, roleOf, type Role } from "@/domain/roles";
import { addMember, removeMember, updateMember } from "@/server/team-actions";

type Member = { id: string; name: string; email: string; role: Role | "member"; crewId: string | null; canApprove: boolean };
type Crew = { id: string; name: string };

const select = "h-9 rounded-md border bg-white px-2 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/**
 * Owner-only settings section: who works in the company, their role and crew.
 * With just the owner it is one line and an "add" form, nothing else.
 */
export function TeamCard({ members, crews, meId }: { members: Member[]; crews: Crew[]; meId: string }) {
  const t = useTranslations("team");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", role: "installer" as Role, crewId: "" });
  const [adding, setAdding] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok && r.error) setError(t(`errors.${r.error}` as "errors.emailTaken"));
  });

  const add = () => run(async () => {
    const r = await addMember({ name: form.name, email: form.email, role: form.role, crewId: form.crewId || null, canApprove: false });
    if (r.ok) { setForm({ name: "", email: "", role: "installer", crewId: "" }); setAdding(false); }
    return r;
  });

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-sm font-semibold">{t("title")}</h2>
        <p className="text-xs text-muted-foreground">{members.length > 1 ? t("hintTeam") : t("hintSolo")}</p>
      </div>
      <ul className="divide-y rounded-md border">
        {members.map((m) => {
          const role = roleOf(m);
          return (
            <li key={m.id} className="flex flex-col gap-2 px-3 py-2.5 text-sm sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate font-medium">{m.name}{m.id === meId && <span className="font-normal text-muted-foreground"> ({t("me")})</span>}</span>
                <span className="truncate text-xs text-muted-foreground">{m.email}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label={t("role")} className={select} value={role} disabled={pending || m.id === meId}
                  onChange={(e) => run(() => updateMember(m.id, { role: e.target.value as Role }))}>
                  {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
                </select>
                {role === "installer" && (
                  <select aria-label={t("crew")} className={select} value={m.crewId ?? ""} disabled={pending}
                    onChange={(e) => run(() => updateMember(m.id, { crewId: e.target.value || null }))}>
                    <option value="">{t("noCrew")}</option>
                    {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                )}
                {role === "office" && (
                  <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                    <input type="checkbox" checked={m.canApprove} disabled={pending} onChange={(e) => run(() => updateMember(m.id, { canApprove: e.target.checked }))} />
                    {t("canApprove")}
                  </label>
                )}
                {m.id !== meId && (
                  <Button size="icon" variant="ghost" aria-label={t("remove")} disabled={pending}
                    onClick={() => confirm(t("removeConfirm", { name: m.name })) && run(() => removeMember(m.id))}>
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">{t("rolesHelp")}</p>

      {adding ? (
        <form className="flex flex-col gap-3 rounded-md border bg-zinc-50/60 p-3" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5"><Label htmlFor="tm-name">{t("name")}</Label><Input id="tm-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="flex flex-col gap-1.5"><Label htmlFor="tm-email">{t("email")}</Label><Input id="tm-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tm-role">{t("role")}</Label>
              <select id="tm-role" className={select} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
              </select>
            </div>
            {form.role === "installer" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tm-crew">{t("crew")}</Label>
                <select id="tm-crew" className={select} value={form.crewId} onChange={(e) => setForm({ ...form, crewId: e.target.value })}>
                  <option value="">{t("noCrew")}</option>
                  {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t("signInNote")}</p>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || !form.name.trim() || !form.email.trim()}><Plus />{t("add")}</Button>
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>{t("cancel")}</Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="w-fit" onClick={() => setAdding(true)}><Plus />{t("addPerson")}</Button>
      )}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </Card>
  );
}
