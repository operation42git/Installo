import { getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { currentCompany, currentUser } from "@/server/company";
import { UserMenu } from "@/components/app/user-menu";
import { getCatalog } from "@/server/queries";
import { SettingsForm } from "./settings-form";

export async function generateMetadata() {
  return { title: (await getTranslations("settings"))("title") };
}

export default async function SettingsPage() {
  const t = await getTranslations("settings");
  const [user, company] = await Promise.all([currentUser(), currentCompany()]);
  const { series } = await getCatalog(company);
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
        }}
        currency={company.currency}
      />
      <div className="md:hidden"><UserMenu compact name={user.name} isDemo={user.isDemo} /></div>
    </Page>
  );
}
