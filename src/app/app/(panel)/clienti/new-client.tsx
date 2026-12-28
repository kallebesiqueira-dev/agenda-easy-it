"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ErrorNote, FormActions, Modal } from "@/components/panel/client";
import { HeroButton, IconPlus } from "@/components/page-hero";
import { importCustomers } from "./actions";
import { useT } from "@/lib/i18n/use-lang";

/** Cadastra um cliente à mão (telefone repetido não altera o cadastro que já existe). */
export function NewClient() {
  const tr = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await importCustomers([{ name: name.trim(), phone }]);
      if (result.error) return setError(result.error);
      if (!result.created) return setError(tr("Esiste già un cliente con questo telefono.", "There's already a client with this phone number."));
      setOpen(false);
      setName("");
      setPhone("");
      router.refresh();
    });
  }

  return (
    <>
      <HeroButton onClick={() => { setError(null); setOpen(true); }}>
        <IconPlus />
        {tr("Nuovo cliente", "New client")}
      </HeroButton>
      {open && (
        <Modal title={tr("Nuovo cliente", "New client")} onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
              <input autoFocus required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="w-full" placeholder={tr("Es.: Paolo Verdi", "E.g. Paolo Verdi")} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">{tr("WhatsApp", "WhatsApp")}</span>
              <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full" placeholder="333 123 4567" />
            </label>
            <ErrorNote>{error}</ErrorNote>
            <FormActions pending={pending} onCancel={() => setOpen(false)} />
          </form>
        </Modal>
      )}
    </>
  );
}
