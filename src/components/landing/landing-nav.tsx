"use client";

/** Menu do topo: uma gota verde corre até o nome que está com o mouse em cima. */

import { useState, type FocusEvent, type PointerEvent } from "react";
import GooeyNav from "@/components/reactbits/GooeyNav";

export function LandingNav({ items }: { items: string[][] }) {
  const [index, setIndex] = useState(0);
  const [on, setOn] = useState(false);

  const pick = (e: PointerEvent | FocusEvent) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-gooey-index]");
    if (!item) return;
    setIndex(Number(item.dataset.gooeyIndex));
    setOn(true);
  };

  return (
    <div className="ld-nav" data-on={on ? "" : undefined} onPointerOver={pick} onPointerLeave={() => setOn(false)} onFocus={pick} onBlur={() => setOn(false)}>
      <GooeyNav
        items={items.map(([label, href]) => ({ label, href }))}
        activeIndex={index}
        color="#c6ff3d"
        activeTextColor="#121014"
        frame={false}
        hoverEffect={false}
        particleCount={11}
        spread={34}
        animationTime={520}
        timeVariance={220}
        gooeyness={0.6}
        wobble={0.7}
      />
    </div>
  );
}
