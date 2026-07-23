import { notFound } from "next/navigation";
import { getMetaById } from "@/lib/queries/metas";
import { MetaForm } from "@/components/metas/meta-form";

export default async function EditarMetaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const meta = await getMetaById(id);

  if (!meta) return notFound();

  return (
    <div className="pb-4">
      <MetaForm meta={meta} />
    </div>
  );
}
