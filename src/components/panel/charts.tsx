"use client";

/** Gráficos do Financeiro, em SVG: entradas no tempo e receita por origem. */

import { useEffect, useId, useRef, useState } from "react";
import { formatEUR } from "@/lib/money";
import { useT } from "@/lib/i18n/use-lang";
import type { Tr } from "@/lib/i18n";

const H = 240;
const PAD = { top: 12, right: 14, bottom: 26, left: 52 };

/** Teto "redondo" do eixo (1, 2, 2,5 ou 5 × 10ⁿ), dividido em 4. */
function niceMax(value: number): number {
  if (value <= 0) return 10000;
  const pow = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 4, 5, 10].map((m) => m * pow).find((m) => m >= value)!;
}
const short = (minor: number, tr: Tr) => {
  const v = minor / 100;
  return v >= 1000 ? tr(`${(v / 1000).toLocaleString(tr.locale, { maximumFractionDigits: 1 })} mila`, `${(v / 1000).toLocaleString(tr.locale, { maximumFractionDigits: 1 })}k`) : v.toLocaleString(tr.locale, { maximumFractionDigits: 0 });
};

export function FlowChart({ points }: { points: { label: string; minor: number }[] }) {
  const tr = useT();
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Largura real: no celular o texto do eixo continua legível.
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e.contentRect.width > 0 && setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const max = niceMax(Math.max(...points.map((p) => p.minor)));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.minor).toFixed(1)}`).join("");
  const base = PAD.top + innerH;
  const every = Math.ceil(points.length / Math.max(2, Math.floor(innerW / 64)));
  const active = hover != null ? points[hover] : null;

  function pick(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PAD.left) / innerW) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  return (
    <figure>
      <div ref={box} className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" aria-label={tr("Entrate nel periodo. I valori sono nella tabella qui sotto.", "Income over the period. The values are in the table below.")} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((n) => {
            const v = (max / 4) * n;
            return (
              <g key={n}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--separator)" />
                <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--label-2)">{short(v, tr)}</text>
              </g>
            );
          })}
          <path d={`${line}L${x(points.length - 1)},${base}L${x(0)},${base}Z`} fill={`url(#${gradient})`} />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) =>
            i % every === 0 ? (
              <text key={p.label} x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--label-2)">{p.label}</text>
            ) : null
          )}
          {active && hover != null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={base} stroke="var(--border-strong)" />
              <circle cx={x(hover)} cy={y(active.minor)} r="5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
            </>
          )}
        </svg>
        {active && hover != null && (
          <div
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-center text-[12px] whitespace-nowrap shadow-[var(--shadow-md)]"
            style={{ left: `clamp(52px, ${(x(hover) / W) * 100}%, calc(100% - 52px))` }}
          >
            <span className="block text-[var(--label-2)]">{active.label}</span>
            <strong className="tabular-nums">{formatEUR(active.minor)}</strong>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="inline-flex min-h-10 items-center text-[13px] font-semibold text-[var(--tint)]">{tr("Vedi in tabella", "View as table")}</summary>
        {points.some((p) => p.minor !== 0) ? (
          <table className="mt-1 w-full">
            <thead className="sr-only"><tr><th>{tr("Quando", "When")}</th><th>{tr("Entrate", "Income")}</th></tr></thead>
            <tbody>
              {points.filter((p) => p.minor !== 0).map((p) => (
                <tr key={p.label} className="border-b border-[var(--separator)] last:border-0">
                  <td className="py-1.5">{p.label}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{formatEUR(p.minor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-[var(--label-2)]">{tr("Nessuna entrata in questo periodo.", "No income in this period.")}</p>
        )}
      </details>
    </figure>
  );
}

/** Ordem fixa: serviços, produtos, mensalidades (cores conferidas para daltonismo). */
const ORIGIN_COLORS = ["#7c3aed", "#0891b2", "#d97706"];

export function OriginChart({ parts }: { parts: { label: string; minor: number }[] }) {
  const tr = useT();
  const total = parts.reduce((s, p) => s + p.minor, 0);
  const R = 62;
  const C = 2 * Math.PI * R;
  const slices = parts.map((p, i) => ({
    ...p,
    color: ORIGIN_COLORS[i],
    ratio: total > 0 ? p.minor / total : 0,
    offset: total > 0 ? parts.slice(0, i).reduce((s, q) => s + q.minor, 0) / total : 0,
  }));
  const drawn = slices.filter((s) => s.ratio > 0);
  const gap = drawn.length > 1 ? 3 : 0;

  return (
    <div>
      <svg viewBox="0 0 160 160" className="mx-auto block w-44" role="img" aria-label={tr(`Totale ${formatEUR(total)}. Dettagli nella lista accanto.`, `Total ${formatEUR(total)}. Details in the list beside it.`)}>
        <circle cx="80" cy="80" r={R} fill="none" stroke="var(--fill)" strokeWidth="20" />
        {drawn.map((s) => (
          <circle
            key={s.label}
            cx="80"
            cy="80"
            r={R}
            fill="none"
            stroke={s.color}
            strokeWidth="20"
            strokeDasharray={`${Math.max(1, s.ratio * C - gap)} ${C}`}
            strokeDashoffset={-s.offset * C}
            transform="rotate(-90 80 80)"
          >
            <title>{`${s.label}: ${formatEUR(s.minor)}`}</title>
          </circle>
        ))}
        <text x="80" y="80" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--label)">{formatEUR(total)}</text>
        <text x="80" y="96" textAnchor="middle" fontSize="11" fill="var(--label-2)">{tr("Totale", "Total")}</text>
      </svg>
      <ul className="mt-3">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2 border-b border-[var(--separator)] py-2 text-sm last:border-0">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="flex-1">{s.label}</span>
            <span className="text-[var(--label-2)] tabular-nums">{formatEUR(s.minor)}</span>
            <span className="w-11 text-right font-semibold tabular-nums">{Math.round(s.ratio * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
