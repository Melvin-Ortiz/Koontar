"use client";

import { MetaForm } from "@/components/metas/meta-form";

export default function CrearMetaPage() {
  return (
    <div className="pb-4">
      <MetaForm
        onGuardar={(data) => {
          console.log("Nueva meta creada:", data);
        }}
      />
    </div>
  );
}
