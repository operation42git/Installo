import { DEFAULT_INCLUDED_PIPE_M } from "@/domain/outdoor";
import { getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { currentCompany, currentUser } from "@/server/company";
import { UserMenu } from "@/components/app/user-menu";
import { getCatalog, listTechnicians } from "@/server/queries";
import { CrewCard } from "./crew-card";
import { InstallApp } from "@/components/app/install-app";
import { SettingsForm } from "./settings-form";
import { materialSettings } from "@/domain/materials";

export async function generateMetadata() {
  return { title: (await getTranslations("settings"))("title") };
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const [user, company] = await Promise.all([currentUser(), currentCompany()]);
  const [{ series }, techs] = await Promise.all([getCatalog(company), listTechnicians(company.id)]);
  const allBrands = [...new Set(series.map((s) => s.brand))];
  return (
    <Page>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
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
      <InstallApp />
      <CrewCard techs={techs.map((x) => ({ id: x.id, name: x.name, isSelf: x.isSelf }))} />
      <div className="md:hidden"><UserMenu compact name={user.name} isDemo={user.isDemo} /></div>
    </Page>
  );
}
