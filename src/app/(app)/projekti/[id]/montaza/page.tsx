import { getLocale, getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { estimateDuration } from "@/domain/quote";
import { addDays, todayIn, workDaysAfter } from "@/domain/schedule";
import { loadProjectWithCatalog } from "@/server/load";
import { appointmentForProject, listAppointments, listTechnicians } from "@/server/queries";
import { ScheduleForm } from "./schedule-form";

export async function generateMetadata() {
  return { title: (await getTranslations("schedule"))("title") };
}

export default async function MontazaPage({ params }: PageProps<"/projekti/[id]/montaza">) {
  const { id } = await params;
  const [t, locale] = await Promise.all([getTranslations("schedule"), getLocale()]);
  const { project, company, country, catalog } = await loadProjectWithCatalog(id);
  const today = todayIn(country.timeZone);
  const days = workDaysAfter(today, 18);
  const [current, techs, bookings] = await Promise.all([
    appointmentForProject(company.id, id),
    listTechnicians(company.id),
    listAppointments(company.id, today, addDays(days[days.length - 1], 2)),
  ]);
  const units = project.rooms.filter((r) => r.chosen || r.offered.length).length;
  const picked = project.rooms
    .filter((r) => r.chosen)
    .map((r) => { const s = catalog.series.find((x) => x.id === r.chosen); return s ? `${s.brand.split(" ")[0]} ${s.name}` : ""; })
    .filter(Boolean);
  return (
    <Page>
      <PageHeader
        title={current ? t("change") : t("title")}
        subtitle={[project.customerName, project.siteAddress, picked.join(", ")].filter(Boolean).join(" · ")}
      />
      <ScheduleForm
        projectId={id}
        days={days}
        units={units}
        current={current ? { id: current.id, date: current.date, slot: current.slot, duration: current.duration, technicianId: current.technicianId } : null}
        estimate={estimateDuration(units)}
        bookings={bookings.map((b) => ({ id: b.id, date: b.date, slot: b.slot, duration: b.duration, technicianId: b.technicianId }))}
        techs={techs.map((x) => ({ id: x.id, name: x.name, isSelf: x.isSelf }))}
        customer={{ name: project.customerName, phone: project.customerPhone, email: project.customerEmail }}
        company={{ name: company.name, phone: company.phone ?? "" }}
        locale={locale}
      />
    </Page>
  );
}
