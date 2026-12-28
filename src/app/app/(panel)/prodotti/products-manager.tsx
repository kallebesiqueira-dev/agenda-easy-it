"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/types/database";
import { formatEUR, parseEURToMinor } from "@/lib/money";
import { mediaUrl, uploadMedia } from "@/lib/storage";
import { IconAlert, IconBag, IconChart, IconCheckCircle, IconDownload, IconPencil, IconWallet } from "@/components/icons";
import { ErrorNote, FormActions, Modal, PhotoField, SearchField, TabPanels } from "@/components/panel/client";
import { Badge, BTN_GHOST, EmptyState, Panel, StatGrid, StatTile, Thumb } from "@/components/panel/ui";
import { HeroButton, IconPlus, PageHero } from "@/components/page-hero";
import {
  deleteProduct,
  recordProductSale,
  saveProduct,
  undoProductSale,
} from "./actions";
import { useT } from "@/lib/i18n/use-lang";

type ProductRow = Pick<
  Product,
  | "id"
  | "name"
  | "description"
  | "price_minor"
  | "cost_minor"
  | "sku"
  | "track_stock"
  | "stock"
  | "min_stock"
  | "active"
  | "image_path"
  | "sort_order"
>;

export interface RecentSale {
  id: string;
  label: string; // "2× Pomada modeladora"
  totalMinor: number;
  soldAtLabel: string; // "24/10 15:30"
}

export function ProductsManager({
  businessId,
  products,
  monthCount,
  monthRevenueMinor,
  recentSales,
}: {
  businessId: string;
  products: ProductRow[];
  monthCount: number;
  monthRevenueMinor: number;
  recentSales: RecentSale[];
}) {
  const tr = useT();
  const router = useRouter();
  /** null = fechado; "new" = criando; senão id do produto em edição */
  const [editing, setEditing] = useState<string | null>(null);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [pendingSale, startSale] = useTransition();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"todos" | "ativos" | "baixo" | "inativos">("todos");

  const current = products.find((p) => p.id === editing) ?? null;

  function sell(productId: string) {
    setSaleError(null);
    startSale(async () => {
      const result = await recordProductSale({ product_id: productId, qty: 1 });
      if (result.error) setSaleError(result.error);
      else router.refresh();
    });
  }

  function undo(saleId: string) {
    setSaleError(null);
    startSale(async () => {
      const result = await undoProductSale(saleId);
      if (result.error) setSaleError(result.error);
      else router.refresh();
    });
  }

  const isLow = (p: ProductRow) => p.track_stock && p.stock <= p.min_stock;
  const low = products.filter((p) => p.active && isLow(p)).length;
  const q = query.trim().toLowerCase();
  const visible = products.filter(
    (p) =>
      (filter === "todos" || (filter === "baixo" ? p.active && isLow(p) : p.active === (filter === "ativos"))) &&
      (!q || `${p.name} ${p.sku ?? ""}`.toLowerCase().includes(q))
  );

  function exportCsv() {
    // O apóstrofo impede a planilha de executar um nome como fórmula.
    const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const money = (minor: number | null) => (minor == null ? "" : (minor / 100).toFixed(2).replace(".", ","));
    const rows = [
      [tr("Prodotto", "Product"), "SKU", tr("Prezzo", "Price"), tr("Costo", "Cost"), tr("Scorte", "Stock"), tr("Scorta minima", "Minimum stock"), tr("Attivo", "Active")],
      ...products.map((p) => [
        p.name,
        p.sku ?? "",
        money(p.price_minor),
        money(p.cost_minor),
        p.track_stock ? String(p.stock) : "",
        p.track_stock ? String(p.min_stock) : "",
        p.active ? tr("Sì", "Yes") : "No",
      ]),
    ];
    const csv = `\uFEFF${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = tr("prodotti-agenda-easy.csv", "agenda-easy-products.csv");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4">
      <PageHero
        title={tr("Prodotti e scorte", "Products and stock")}
        subtitle={tr("Vetrina sulla tua pagina e controllo di ciò che esce", "A shop window on your page and control of what goes out")}
        action={
          <div className="flex max-w-[calc(100vw-80px)] flex-wrap gap-2">
            <HeroButton onClick={() => setEditing("new")}>
              <IconPlus />
              {tr("Nuovo prodotto", "New product")}
            </HeroButton>
            {products.length > 0 && (
              <button type="button" onClick={exportCsv} className={BTN_GHOST}>
                <IconDownload size={18} />
                {tr("Esporta", "Export")}
              </button>
            )}
          </div>
        }
      />

      <StatGrid>
        <StatTile icon={IconWallet} label={tr("Venduto questo mese", "Sold this month")} value={formatEUR(monthRevenueMinor)} />
        <StatTile icon={IconBag} tone="info" label={tr("Pezzi venduti nel mese", "Items sold this month")} value={monthCount} />
        <StatTile icon={IconCheckCircle} tone="ok" label={tr("Prodotti attivi", "Active products")} value={products.filter((p) => p.active).length} />
        <StatTile icon={IconAlert} tone={low > 0 ? "bad" : "muted"} label={tr("Con scorte basse", "Low on stock")} value={low} />
      </StatGrid>

      <ErrorNote>{saleError}</ErrorNote>

      {editing && (
        <Modal title={current ? tr("Modifica prodotto", "Edit product") : tr("Nuovo prodotto", "New product")} onClose={() => setEditing(null)}>
          <ProductForm
            key={editing}
            businessId={businessId}
            product={current}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      <TabPanels
        label={tr("Prodotti e vendite", "Products and sales")}
        tabs={[
          {
            key: "produtos",
            label: tr("Prodotti", "Products"),
            icon: <IconBag size={17} />,
            count: products.length,
            content:
              products.length === 0 ? (
                <Panel>
                  <EmptyState icon={IconBag}>
                    {tr("Aggiungi i prodotti per mostrarli in vetrina sulla tua pagina. L'ordine arriva sul tuo WhatsApp.", "Add products to show them on your public page. Orders arrive on your WhatsApp.")}
                  </EmptyState>
                </Panel>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <SearchField value={query} onChange={setQuery} placeholder={tr("Cerca un prodotto…", "Search products…")} />
                    <select aria-label={tr("Filtra prodotti", "Filter products")} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="rounded-full! px-4 sm:w-56">
                      <option value="todos">{tr("Tutti i prodotti", "All products")}</option>
                      <option value="ativos">{tr("Attivi", "Active")}</option>
                      <option value="baixo">{tr("Scorte basse", "Low stock")}</option>
                      <option value="inativos">{tr("Inattivi", "Inactive")}</option>
                    </select>
                  </div>
                  <Panel flush>
                    {visible.length === 0 ? (
                      <EmptyState icon={IconBag}>{tr("Nessun prodotto trovato.", "No products found.")}</EmptyState>
                    ) : (
                      <table className="crm-table">
                        <thead>
                          <tr>
                            <th>{tr("Prodotto", "Product")}</th>
                            <th className="hidden sm:table-cell">{tr("Scorte", "Stock")}</th>
                            <th className="num hidden sm:table-cell">{tr("Prezzo", "Price")}</th>
                            <th className="hidden md:table-cell">{tr("Stato", "Status")}</th>
                            <th>{tr("Vendita", "Sale")}</th>
                            <th><span className="sr-only">{tr("Modifica", "Edit")}</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {visible.map((p) => {
                            const out = p.track_stock && p.stock <= 0;
                            const status = !p.active ? (
                              <Badge>{tr("Non attivo", "Inactive")}</Badge>
                            ) : out ? (
                              <Badge tone="bad">{tr("Esaurito", "Out of stock")}</Badge>
                            ) : isLow(p) ? (
                              <Badge tone="warn">{tr("Basse", "Low")}</Badge>
                            ) : (
                              <Badge tone="ok">{tr("Attivo", "Active")}</Badge>
                            );
                            return (
                              <tr key={p.id}>
                                <td>
                                  <button type="button" onClick={() => setEditing(p.id)} className="flex min-w-0 items-center gap-3 text-left">
                                    <Thumb whole src={mediaUrl(p.image_path)} icon={IconBag} />
                                    <span className="min-w-0">
                                      <span className="block font-semibold [overflow-wrap:anywhere]">{p.name}</span>
                                      {p.sku && <span className="hidden text-[13px] text-[var(--label-2)] sm:block">{p.sku}</span>}
                                      <span className="block text-[13px] text-[var(--label-2)] sm:hidden">
                                        {formatEUR(p.price_minor)}
                                        {p.track_stock && ` · ${p.stock} ${tr("pz.", "pcs")}`}
                                      </span>
                                      <span className="mt-1 block md:hidden">{(!p.active || out || isLow(p)) && status}</span>
                                    </span>
                                  </button>
                                </td>
                                <td className="hidden whitespace-nowrap sm:table-cell">{p.track_stock ? tr(`${p.stock} pz.`, `${p.stock} pcs`) : "—"}</td>
                                <td className="num hidden font-semibold sm:table-cell">{formatEUR(p.price_minor)}</td>
                                <td className="hidden md:table-cell">{status}</td>
                                <td className="w-20">
                                  <button
                                    type="button"
                                    disabled={pendingSale || out}
                                    onClick={() => sell(p.id)}
                                    aria-label={tr(`Registra una vendita di ${p.name}`, `Record a sale of ${p.name}`)}
                                    className="ui-press min-h-10 rounded-full bg-[var(--tint-soft)] px-3.5 text-[13px] font-semibold whitespace-nowrap text-[var(--tint-deep)] disabled:opacity-50"
                                  >
                                    {tr("+1 vendita", "+1 sale")}
                                  </button>
                                </td>
                                <td className="w-12 pl-0!">
                                  <button type="button" onClick={() => setEditing(p.id)} aria-label={tr(`Modifica ${p.name}`, `Edit ${p.name}`)} className="ui-press grid size-10 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--fill)]">
                                    <IconPencil size={18} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </Panel>
                </div>
              ),
          },
          {
            key: "vendas",
            label: tr("Ultime vendite", "Latest sales"),
            icon: <IconChart size={17} />,
            content: (
              <Panel flush>
                {recentSales.length === 0 ? (
                  <EmptyState icon={IconChart}>
                    {tr("Hai venduto in negozio? Tocca", "Sold one at the desk? Tap")} <strong>{tr("+1 vendita", "+1 sale")}</strong> {tr("sul prodotto per farlo entrare nel report del mese.", "on the product to add it to this month's report.")}
                  </EmptyState>
                ) : (
                  <div className="crm-scroll"><table className="crm-table">
                    <thead>
                      <tr><th>{tr("Vendita", "Sale")}</th><th className="num">{tr("Totale", "Total")}</th><th><span className="sr-only">{tr("Annulla vendita", "Undo")}</span></th></tr>
                    </thead>
                    <tbody>
                      {recentSales.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <span className="block font-semibold [overflow-wrap:anywhere]">{s.label}</span>
                            <span className="block text-[13px] text-[var(--label-2)]">{s.soldAtLabel}</span>
                          </td>
                          <td className="num font-semibold">{formatEUR(s.totalMinor)}</td>
                          <td className="w-24">
                            <button type="button" disabled={pendingSale} onClick={() => undo(s.id)} className="min-h-10 text-[13px] font-semibold text-[var(--tint)] disabled:opacity-60">
                              {tr("Annulla vendita", "Undo")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                )}
              </Panel>
            ),
          },
        ]}
      />
    </div>
  );
}

function ProductForm({
  businessId,
  product,
  onDone,
  onCancel,
}: {
  businessId: string;
  product: ProductRow | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const tr = useT();
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(
    product ? (product.price_minor / 100).toFixed(2).replace(".", ",") : ""
  );
  const [cost, setCost] = useState(
    product?.cost_minor != null
      ? (product.cost_minor / 100).toFixed(2).replace(".", ",")
      : ""
  );
  const [sku, setSku] = useState(product?.sku ?? "");
  const [trackStock, setTrackStock] = useState(product?.track_stock ?? false);
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [minStock, setMinStock] = useState(String(product?.min_stock ?? 0));
  const [active, setActive] = useState(product?.active ?? true);
  const [imagePath, setImagePath] = useState(product?.image_path ?? null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const priceMinor = parseEURToMinor(price);
    if (priceMinor === null) {
      setError(tr("Prezzo non valido. Es.: 39,00", "Invalid price. E.g. 39,00"));
      return;
    }
    let costMinor: number | null = null;
    if (cost.trim() !== "") {
      costMinor = parseEURToMinor(cost);
      if (costMinor === null) {
        setError(tr("Costo non valido. Es.: 18,00 (o lascia vuoto)", "Invalid cost. E.g. 18,00 (or leave blank)"));
        return;
      }
    }
    const stockN = Number(stock);
    const minStockN = Number(minStock);
    if (!Number.isInteger(stockN) || stockN < 0 || !Number.isInteger(minStockN) || minStockN < 0) {
      setError(tr("Scorte e scorta minima devono essere numeri interi.", "Stock and minimum stock must be whole numbers."));
      return;
    }
    startTransition(async () => {
      let finalImagePath = imagePath;
      if (imageFile) {
        try {
          finalImagePath = await uploadMedia(businessId, "products", imageFile);
        } catch {
          setError(tr("Non riesco a caricare la foto. Riprova.", "Couldn't upload the photo. Please try again."));
          return;
        }
      }
      const result = await saveProduct({
        id: product?.id,
        name: name.trim(),
        description: description.trim() || null,
        price_minor: priceMinor,
        cost_minor: costMinor,
        sku: sku.trim() || null,
        track_stock: trackStock,
        stock: stockN,
        min_stock: minStockN,
        active,
        image_path: finalImagePath,
        sort_order: product?.sort_order ?? 0,
      });
      if (result.error) setError(result.error);
      else onDone();
    });
  }

  function onDelete() {
    if (!product) return;
    startTransition(async () => {
      const result = await deleteProduct(product.id);
      if (result.error) setError(result.error);
      else onDone();
    });
  }

  const previewUrl = imageFile
    ? URL.createObjectURL(imageFile)
    : mediaUrl(imagePath);

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4"
    >
      <label className="block">
        <span className="mb-1 block text-sm font-medium">{tr("Nome", "Name")}</span>
        <input
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full"
          placeholder={tr("Cera modellante", "Styling wax")}
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">
          {tr("Descrizione (facoltativa)", "Description (optional)")}
        </span>
        <input
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full"
          placeholder={tr("Tenuta forte, effetto opaco", "Strong hold, matte finish")}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">{tr("Prezzo di vendita (€)", "Sale price (€)")}</span>
          <input
            required
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full"
            placeholder="39,00"
          />
        </label>
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">
            {tr("Costo (€)", "Cost (€)")} <span className="font-normal text-zinc-400">{tr("— facoltativo", "— optional")}</span>
          </span>
          <input
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="w-full"
            placeholder="18,00"
          />
        </label>
        <label className="block min-w-28 flex-1">
          <span className="mb-1 block text-sm font-medium">
            SKU <span className="font-normal text-zinc-400">{tr("— facoltativo", "— optional")}</span>
          </span>
          <input
            maxLength={60}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            className="w-full"
            placeholder={tr("CER-001", "WAX-001")}
          />
        </label>
      </div>

      <div className="rounded-xl bg-[var(--fill-2)] p-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={trackStock}
            onChange={(e) => setTrackStock(e.target.checked)}
          />
          {tr("Controlla le scorte di questo prodotto", "Track stock for this product")}
        </label>
        {trackStock && (
          <div className="mt-3 flex flex-wrap gap-3">
            <label className="block min-w-28 flex-1">
              <span className="mb-1 block text-sm font-medium">{tr("Disponibili", "In stock")}</span>
              <input
                inputMode="numeric"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full"
                placeholder="0"
              />
            </label>
            <label className="block min-w-28 flex-1">
              <span className="mb-1 block text-sm font-medium">
                {tr("Scorta minima", "Minimum stock")} <span className="font-normal text-zinc-400">{tr("— avviso", "— alert")}</span>
              </span>
              <input
                inputMode="numeric"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="w-full"
                placeholder="0"
              />
            </label>
          </div>
        )}
        {trackStock && (
          <p className="mt-2 text-xs text-[var(--label-3)]">
            {tr("Ogni vendita registrata scala le scorte; annullandola, il pezzo torna disponibile. A zero le vendite si bloccano.", "Each recorded sale lowers the stock; undoing it puts the item back. Sales are blocked at zero.")}
          </p>
        )}
      </div>
      <PhotoField
        whole
        previewUrl={previewUrl}
        icon={IconBag}
        onPick={setImageFile}
        onRemove={() => {
          setImageFile(null);
          setImagePath(null);
        }}
      />

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
        {tr("Visibile sulla pagina pubblica", "Visible on the public page")}
      </label>

      <ErrorNote>{error}</ErrorNote>
      <FormActions pending={pending} onCancel={onCancel} onDelete={product ? onDelete : undefined} />
    </form>
  );
}
