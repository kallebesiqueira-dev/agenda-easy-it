/**
 * Lê uma lista de clientes de qualquer origem comum: CSV/planilha (Excel,
 * Google, outro sistema), contatos do celular (.vcf) ou texto colado.
 * Puro e sem rede: roda no navegador, para a pessoa conferir antes de salvar.
 */

import type { Tr } from "@/lib/i18n";

import { normalizePhone as digits } from "@/lib/phone";

export interface ImportContact {
  name: string;
  phone: string;
}
export interface ImportResult {
  contacts: ImportContact[];
  /** Linhas sem nome ou telefone aproveitável (texto original, para conferir). */
  skipped: string[];
  /** Telefones repetidos na própria lista. */
  duplicates: number;
}

/** Sole cifre senza +39; null se non è un numero italiano plausibile. */
export function normalizePhone(raw: string): string | null {
  const d = digits(raw);
  return /^3\d{8,9}$/.test(d) || /^0\d{5,10}$/.test(d) ? d : null;
}

/** CSV com aspas e quebras de linha dentro do campo. */
function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (c === delimiter) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}

function detectDelimiter(text: string): string {
  const sample = text.split("\n").slice(0, 20).join("\n");
  const count = (d: string) => sample.split(d).length - 1;
  return ["\t", ";", ","].reduce((best, d) => (count(d) > count(best) ? d : best), "\t");
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const PHONE_HEADER = /(telefono|cellulare|numero|telefone|celular|whats|fone|phone|mobile)/;
const PHONE_LABEL = /(label|type|tipo|etichetta)/;

function headerColumns(row: string[]) {
  const heads = row.map(plain);
  const phones = heads.flatMap((h, i) => (PHONE_HEADER.test(h) && !PHONE_LABEL.test(h) ? [i] : []));
  const find = (re: RegExp) => heads.findIndex((h) => re.test(h));
  const full = find(/^(nome( completo| e cognome| del cliente| do cliente)?|name|cliente|full name)$/);
  const first = find(/^(first name|given name|primo nome)$/);
  const middle = find(/^(middle name|additional name|secondo nome)$/);
  const last = find(/^(last name|family name|cognome|sobrenome)$/);
  const names = first >= 0 ? [first, middle, last].filter((i) => i >= 0) : full >= 0 ? [full, last].filter((i) => i >= 0) : [];
  // Só é cabeçalho se nenhuma célula for um telefone de verdade.
  if (phones.length === 0 || names.length === 0 || row.some((c) => normalizePhone(c))) return null;
  return { phones, names };
}

function parseVcard(text: string, tr: Tr): { name: string; phones: string[]; raw: string }[] {
  const unfolded = text.replace(/=\n/g, "").replace(/\n[ \t]/g, "");
  return unfolded
    .split(/BEGIN:VCARD/i)
    .slice(1)
    .map((card) => {
      let name = "";
      let structured = "";
      const phones: string[] = [];
      for (const line of card.split("\n")) {
        const at = line.indexOf(":");
        if (at < 0) continue;
        const key = line.slice(0, at).toUpperCase().replace(/^ITEM\d+\./, "");
        let value = line.slice(at + 1).trim();
        if (key.includes("QUOTED-PRINTABLE")) {
          try {
            value = decodeURIComponent(value.replace(/%/g, "%25").replace(/=([0-9A-F]{2})/gi, "%$1"));
          } catch {
            // Mantém como veio.
          }
        }
        const prop = key.split(";")[0];
        if (prop === "FN") name = value;
        else if (prop === "N") {
          const [last, first, mid] = value.split(";");
          structured = [first, mid, last].filter(Boolean).join(" ");
        } else if (prop === "TEL") phones.push(value.replace(/^tel:/i, ""));
      }
      const label = (name || structured).replace(/\\([,;\\])/g, "$1");
      return { name: label, phones, raw: label || phones[0] || tr("contatto senza nome", "unnamed contact") };
    });
}

/** Linha solta: "Maria Rossi - 333 123 4567". */
function parseLoose(line: string): { name: string; phones: string[] } {
  const match = line.match(/\+?\(?\d[\d\s().+-]{6,}\d/);
  if (!match) return { name: line, phones: [] };
  return { name: line.replace(match[0], " ").replace(/^[\s\-–:;,|]+|[\s\-–:;,|]+$/g, ""), phones: [match[0]] };
}

export function parseContacts(input: string, tr: Tr): ImportResult {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!text) return { contacts: [], skipped: [], duplicates: 0 };

  let entries: { name: string; phones: string[]; raw: string }[];
  if (/BEGIN:VCARD/i.test(text)) {
    entries = parseVcard(text, tr);
  } else {
    const rows = parseCsv(text, detectDelimiter(text));
    const header = headerColumns(rows[0]);
    entries = (header ? rows.slice(1) : rows).map((row) => {
      const raw = row.filter(Boolean).join(" · ");
      if (header) {
        return {
          name: header.names.map((i) => row[i] ?? "").filter(Boolean).join(" "),
          // O Google junta vários números na mesma célula com ":::".
          phones: header.phones.flatMap((i) => (row[i] ?? "").split(":::")),
          raw,
        };
      }
      const phones = row.filter((c) => normalizePhone(c) && !/[a-zà-ú]/i.test(c));
      if (phones.length > 0) {
        const name = row.find((c) => /[a-zà-ú]{2}/i.test(c) && !c.includes("@")) ?? "";
        return { name, phones, raw };
      }
      return { ...parseLoose(row.join(" ")), raw };
    });
  }

  const seen = new Map<string, ImportContact>();
  const skipped: string[] = [];
  let duplicates = 0;
  for (const e of entries) {
    const name = e.name.replace(/\s+/g, " ").trim().slice(0, 80);
    const valid = e.phones.map(normalizePhone).filter((p): p is string => p !== null);
    // Vários números: prefere o celular, que é o do WhatsApp.
    const phone = valid.find((p) => p.startsWith("3")) ?? valid[0];
    if (!phone || name.length < 2) skipped.push(e.raw.slice(0, 80));
    else if (seen.has(phone)) duplicates++;
    else seen.set(phone, { name, phone });
  }
  return { contacts: [...seen.values()], skipped, duplicates };
}
