import { getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { estimateDuration } from "@/domain/quote";
import { loadProject } from "@/server/load";
import { ScheduleForm } from "./schedule-form";

export async function generateMetadata() {
  return { title: (await getTranslations("schedule"))("title") };
}

export default async function MontazaPage({ params }: PageProps<"/projekti/[id]/montaza">) {
  const { id } = await params;
  const t = await getTranslations("schedule");
  const { project } = await loadProject(id);
  const units = project.rooms.filter((r) => r.chosen || r.offered.length).length;
  return (
    <Page>
      <PageHeader title={t("title")} subtitle={`${project.customerName} · ${project.siteAddress}`} />
      <ScheduleForm
        projectId={id}
        initial={{ date: project.installDate, slot: project.installSlot, duration: project.installDuration ?? estimateDuration(units) }}
        customer={{ name: project.customerName, phone: project.customerPhone }}
      />
    </Page>
  );
}
