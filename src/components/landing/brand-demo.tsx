"use client";

import { useRef, useState } from "react";
import { applyAccent, DEFAULT_ACCENT } from "@/components/accent";
import { useT } from "@/lib/i18n/use-lang";
import { perLang, type Tr } from "@/lib/i18n";

const SWATCHES = perLang((tr: Tr) => ([[tr("Viola", "Violet"), DEFAULT_ACCENT], [tr("Oceano", "Ocean"), "#2f6fe0"], [tr("Corallo", "Coral"), "#ff7f61"], [tr("Ambra", "Amber"), "#e0a43a"], [tr("Rosa", "Pink"), "#e48aa6"], [tr("Grafite", "Graphite"), "#4a4f57"]]));

/** Teste da cor da marca: pinta só o telefone de exemplo, não a página. */
export function BrandDemo({ children }: { children: React.ReactNode }) {
  const tr = useT();
  const [color, setColor] = useState(DEFAULT_ACCENT);
  const phone = useRef<HTMLDivElement>(null);
  const pick = (hex: string) => {
    setColor(hex);
    if (phone.current) applyAccent(phone.current, hex);
  };
  return (
    <div className="grid items-center gap-10 md:grid-cols-[1fr_auto] md:gap-16">
      <div>
        <h3 className="ld-h3 text-[clamp(28px,3.4vw,46px)]!">{tr("Il tuo marchio su tutta la pagina.", "Your brand across the whole page.")}</h3>
        <p className="ld-body mt-4 max-w-md">{tr("Scegli il colore nelle impostazioni: pulsanti, agenda e pagina del cliente lo seguono. Provalo qui.", "Pick the colour in settings: buttons, calendar and client page follow. Try it here.")}</p>
        <div className="ld-swatches mt-7 flex flex-wrap gap-1.5" role="group" aria-label={tr("Colore del marchio", "Brand colour")}>
          {SWATCHES(tr).map(([name, hex]) => (
            <button key={hex} type="button" aria-pressed={color === hex} aria-label={name} title={name} onClick={() => pick(hex)} className="ld-swatch"><span style={{ background: hex }} /></button>
          ))}
          <label className="ld-swatch relative" title={tr("Un altro colore", "Another colour")}>
            <span className="bg-[conic-gradient(#ff7f61,#e0a43a,#7c3aed,#2f6fe0,#e48aa6,#ff7f61)]" />
            <input type="color" value={color} onChange={(e) => pick(e.target.value)} aria-label={tr("Un altro colore", "Another colour")} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </label>
        </div>
      </div>
      <div ref={phone} className="accent-scope mx-auto">{children}</div>
    </div>
  );
}
