import { DEFAULT_INCLUDED_PIPE_M } from "@/domain/outdoor";
import { getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { currentActor } from "@/server/company";
import { UserMenu } from "@/components/app/user-menu";
import { getCatalog, listTechnicians } from "@/server/queries";
import { canManageCompany, canManageCrews } from "@/domain/roles";
import { demoSwitchChoices } from "@/server/demo";
import { CrewCard } from "./crew-card";
import { InstallApp } from "@/components/app/install-app";
import { SettingsForm } from "./settings-form";
import { TeamCard } from "./team-card";
import { materialSettings } from "@/domain/materials";

export async function generateMetadata() {
  return { title: (await getTranslations("settings"))("title") };
}

/** Owner: everything. Office: crews. Installer: the app and their account only. */
export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const { user, company, team } = await currentActor();
  const [{ series }, techs, switchTo] = await Promise.all([getCatalog(company), listTechnicians(company.id), demoSwitchChoices(user)]);
  const allBrands = [...new Set(series.map((s) => s.brand))];
  const owner = canManageCompany(user);
  return (
    <Page>
      <PageHeader title={t("title")} subtitle={owner ? t("subtitle") : t("subtitleMember")} />
      {/* phone: the account (and the demo role switch) sits first; laptop has it in the sidebar */}
      <div id="racun" className="md:hidden"><UserMenu compact name={user.name} role={user.role} isDemo={user.isDemo} meId={user.id} switchTo={switchTo} /></div>
      {owner && (
        <SettingsForm
          allBrands={allBrands}
          initial={{
            name: company.name, taxId: company.taxId ?? "", contactName: company.contactName ?? "", phone: company.phone ?? "",
            installPrice: company.settings.installPrice, distributorDiscountBp: company.settings.distributorDiscountBp,
            extras: company.settings.extras, brands: company.settings.brands,
            materials: materialSettings(company.settings.materials),
            includedPipeM: company.settings.includedPipeM ?? DEFAULT_INCLUDED_PIPE_M,
          }}
          currency={company.currency}
        />
      )}
      {owner && (
        <TeamCard
          meId={user.id}
          members={team.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role, crewId: m.crewId, canApprove: m.canApprove }))}
          crews={techs.map((x) => ({ id: x.id, name: x.name }))}
        />
      )}
      {canManageCrews(user) && <CrewCard techs={techs.map((x) => ({ id: x.id, name: x.name, isSelf: x.isSelf }))} />}
      <InstallApp />
    </Page>
  );
}
