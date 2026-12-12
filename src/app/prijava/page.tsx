import { redirect } from "next/navigation";
import { Mail, Snowflake, Sparkles } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LocaleSwitch } from "@/components/app/locale-switch";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInDemo } from "@/server/auth-actions";
import { InstallApp } from "@/components/app/install-app";
import { currentUserOrNull } from "@/server/company";
import { demoLoginEnabled } from "@/server/session";

export async function generateMetadata() {
  return { title: (await getTranslations("auth"))("title") };
}

export default async function LoginPage() {
  if (await currentUserOrNull()) redirect("/projekti");
  const t = await getTranslations("auth");
  const demo = demoLoginEnabled();
  return (
    <div className="flex min-h-dvh flex-col bg-zinc-50">
      <div className="flex justify-end p-4"><LocaleSwitch /></div>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 pb-16">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-white shadow-sm"><Snowflake className="size-6" /></span>
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
        </div>
        <Card className="flex flex-col gap-4 p-5">
          {demo && (
            <>
              <form action={signInDemo}>
                <Button type="submit" size="lg" className="w-full"><Sparkles />{t("demo")}</Button>
              </form>
              <p className="text-xs text-muted-foreground">{t("demoHint")}</p>
              <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{t("or")}<span className="h-px flex-1 bg-border" /></div>
            </>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">{t("email")}</Label>
            <Input id="email" type="email" placeholder={t("emailPh")} disabled className="h-11" />
          </div>
          <Button variant="outline" size="lg" disabled><Mail />{t("emailLogin")}</Button>
          <p className="text-xs text-muted-foreground">{t("soon")}</p>
        </Card>
        <div className="flex justify-center"><InstallApp compact /></div>
      </main>
    </div>
  );
}
