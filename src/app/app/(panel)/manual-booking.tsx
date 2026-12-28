"use client";

/**
 * Agendamento lançado pelo responsável (balcão, telefone, encaixe) na agenda
 * de qualquer profissional da equipe.
 */

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ErrorNote, FormActions, Modal } from "@/components/panel/client";
import { HeroButton, IconPlus } from "@/components/page-hero";
import { formatEUR } from "@/lib/money";
import { createManualAppointment } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

export interface ManualOption {
  id: string;
  name: string;
}
export interface ManualService extends ManualOption {
  priceMinor: number | null;
  durationMinutes: number;
}

export function ManualBooking({
  professionals,
  services,
  defaultDate,
  defaultProfessionalId,
}: {
  professionals: ManualOption[];
  services: ManualService[];
  defaultDate: string;
  defaultProfessionalId: string | null;
}) {
  const tr = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    professionalId: defaultProfessionalId ?? professionals[0]?.id ?? "",
    serviceId: services[0]?.id ?? "",
    date: defaultDate,
    time: "",
    customerName: "",
    customerPhone: "",
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  if (professionals.length === 0 || services.length === 0) return null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createManualAppointment(form);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setForm((f) => ({ ...f, time: "", customerName: "", customerPhone: "" }));
      router.push(`/app?view=giorno&date=${form.date}`);
      router.refresh();
    });
  }

  return (
    <>
      <HeroButton onClick={() => { setError(null); setOpen(true); }}>
        <IconPlus />
        {tr("Nuovo appuntamento", "New appointment")}
      </HeroButton>
      {open && (
        <Modal
          title={tr("Nuovo appuntamento", "New appointment")}
          subtitle={tr("Cliente in negozio, al telefono o fuori programma.", "Client in the shop, on the phone or squeezed in.")}
          onClose={() => setOpen(false)}
        >
          <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Professionista", "Professional")}</span>
          <select value={form.professionalId} onChange={set("professionalId")} className="w-full">
            {professionals.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Servizio", "Service")}</span>
          <select value={form.serviceId} onChange={set("serviceId")} className="w-full">
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.durationMinutes} min
                {s.priceMinor != null ? ` · ${formatEUR(s.priceMinor)}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Data", "Date")}</span>
          <input type="date" required value={form.date} onChange={set("date")} className="w-full" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Orario", "Time")}</span>
          <input type="time" required value={form.time} onChange={set("time")} className="w-full" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("Nome del cliente", "Client name")}</span>
          <input required minLength={2} maxLength={80} value={form.customerName} onChange={set("customerName")} className="w-full" placeholder={tr("Es.: Paolo Verdi", "E.g. Paolo Verdi")} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tr("WhatsApp del cliente", "Client's WhatsApp")}</span>
          <input required inputMode="tel" value={form.customerPhone} onChange={set("customerPhone")} className="w-full" placeholder="333 123 4567" />
        </label>
      </div>

            <ErrorNote>{error}</ErrorNote>
            <FormActions pending={pending} submitLabel={tr("Crea appuntamento", "Create appointment")} onCancel={() => setOpen(false)} />
          </form>
        </Modal>
      )}
    </>
  );
}
