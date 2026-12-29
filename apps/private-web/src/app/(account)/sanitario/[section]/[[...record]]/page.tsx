import { notFound } from "next/navigation";
import { FROM_PARAM, listBackHref } from "../../../../../features/navigation/deep-links";
import { SANITARY_SECTIONS, sanitaryPath } from "../../../../../features/navigation/destinations";
import { SanitaryList, SanitaryDetail } from "../../../../../features/sanitary/screen";
import { loadSanitary } from "../../../../../server/demo/sanitary";

export const metadata = { title: "Control sanitario · Demo" };
export const dynamic = "force-dynamic";

export default async function SanitaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string; record?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section, record } = await params;
  const current = SANITARY_SECTIONS.find((item) => item.key === section);
  if (!current || (record && record.length !== 1)) notFound();
  const { data, records, canRegister } = await loadSanitary();
  const rows = records.filter((item) => item.section === current.key);
  if (!record)
    return <SanitaryList current={current} data={data} rows={rows} canRegister={canRegister} />;
  const entry = rows.find((item) => item.id === record[0]);
  if (!entry && (!data.failure || data.failure.kind === "forbidden")) notFound();
  return (
    <SanitaryDetail
      current={current}
      data={data}
      entry={entry}
      backHref={listBackHref((await searchParams)[FROM_PARAM], sanitaryPath(current.key))}
    />
  );
}
