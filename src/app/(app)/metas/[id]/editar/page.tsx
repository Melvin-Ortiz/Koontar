"use client";

import { use } from "react";
import { notFound } from "next/navigation";
import { objetivos } from "@/lib/demo-data";
import { MetaForm } from "@/components/metas/meta-form";

export default function EditarMetaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const meta = objetivos.find((o) => o.id === id);

  if (!meta) return notFound();

  return (
    <div className="pb-20">
      <MetaForm
        meta={meta}
        onGuardar={(data) => {
          console.log("Meta editada:", data);
        }}
      />
    </div>
  );
}
