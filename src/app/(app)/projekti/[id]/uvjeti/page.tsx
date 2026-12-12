import { getTranslations } from "next-intl/server";
import { DEFAULT_INCLUDED_PIPE_M } from "@/domain/outdoor";
import { StepBar } from "@/components/flow/step-bar";
import { loadProject } from "@/server/load";
import { ConditionsForm } from "./conditions-form";

export async function generateMetadata() {
  return { title: (await getTranslations("steps"))("uvjeti") };
}

export default async function UvjetiPage({ params }: PageProps<"/projekti/[id]/uvjeti">) {
  const { id } = await params;
  const { project, company, country, can } = await loadProject(id);
  return (
    <>
      <StepBar projectId={id} current="uvjeti" customer={project.customerName} />
      <ConditionsForm
        projectId={id}
        initial={project.conditions}
        note={project.note}
        prices={can.seePrices ? company.settings.extras : null}
        includedPipeM={company.settings.includedPipeM ?? DEFAULT_INCLUDED_PIPE_M}
        currency={company.currency}
        intlLocale={country.locale}
      />
    </>
  );
}
