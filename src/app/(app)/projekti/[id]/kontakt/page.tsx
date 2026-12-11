import { getTranslations } from "next-intl/server";
import { StepBar } from "@/components/flow/step-bar";
import { loadProject } from "@/server/load";
import { ContactForm } from "./contact-form";

export async function generateMetadata() {
  return { title: (await getTranslations("steps"))("kontakt") };
}

export default async function KontaktPage({ params }: PageProps<"/projekti/[id]/kontakt">) {
  const { id } = await params;
  const { project } = await loadProject(id);
  return (
    <>
      <StepBar projectId={id} current="kontakt" customer={project.customerName} />
      <ContactForm
        projectId={id}
        initial={{
          customerName: project.customerName,
          customerPhone: project.customerPhone,
          customerEmail: project.customerEmail,
          siteAddress: project.siteAddress,
        }}
      />
    </>
  );
}
