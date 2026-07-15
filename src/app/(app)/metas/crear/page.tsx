"use client";

import { MetaForm } from "@/components/metas/meta-form";

export default function CrearMetaPage() {
  return (
    <div className="pb-20">
      <MetaForm
        onGuardar={(data) => {
          console.log("Nueva meta creada:", data);
        }}
      />
    </div>
  );
}
