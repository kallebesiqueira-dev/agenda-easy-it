"use client";

/** Imagem solta do hero: celulares e objetos em camadas 3D que seguem o mouse. */

import Image from "next/image";
import { useEffect, useRef } from "react";
import { IconCheck, IconMail } from "@/components/icons";
import { useT } from "@/lib/i18n/use-lang";

export function HeroPhones() {
  const tr = useT();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--rx", `${((box.top + box.height / 2 - event.clientY) / innerHeight) * 16}deg`);
      el.style.setProperty("--ry", `${((event.clientX - box.left - box.width / 2) / innerWidth) * 22}deg`);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return (
    <div ref={root} className="ld-loose">
      <div className="ld-loose-3d">
        <div className="ld-dev is-back"><Image src={`/landing/${tr.lang}/hero-agenda.webp`} alt={tr("Pannello con l'agenda della settimana", "Dashboard with the week calendar")} width={824} height={1784} sizes="(max-width: 767px) 45vw, 300px" priority /></div>
        <div className="ld-dev is-front"><Image src={`/landing/${tr.lang}/hero-pagina.webp`} alt={tr("Pagina dove il cliente prenota dal telefono", "Page where clients book on their phone")} width={824} height={1784} sizes="(max-width: 767px) 52vw, 330px" priority /></div>
        <Image src="/landing/3d-calendar.webp" alt="" width={378} height={420} sizes="200px" priority className="ld-obj is-cal" />
        <Image src="/landing/3d-clock.webp" alt="" width={337} height={370} sizes="150px" className="ld-obj is-clock" />
        <div className="ld-chip is-a"><span><IconCheck size={18} /></span><p><b>{tr("Prenotazione confermata", "Booking confirmed")}</b>{tr("Giulia, oggi alle 16:00", "Giulia, today at 16:00")}</p></div>
        <div className="ld-chip is-b"><span><IconMail size={18} /></span><p><b>{tr("Promemoria pronto", "Reminder ready")}</b>{tr("Per domani", "For tomorrow")}</p></div>
      </div>
    </div>
  );
}
