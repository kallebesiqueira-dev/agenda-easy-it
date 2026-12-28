import type { CSSProperties, ReactNode } from "react";
export default function MicroSlats(props: {
  preset?: "swell" | "tide" | "storm" | "signal"; color?: string; glintColor?: string; backgroundColor?: string;
  slatWidth?: number; slatHeight?: number; gap?: number; roundness?: number; speed?: number; interactive?: boolean;
  cursorStrength?: number; cursorSize?: number; swirl?: number; trail?: number; lean?: number; intro?: boolean;
  introDuration?: number; paused?: boolean; className?: string; style?: CSSProperties;
}): ReactNode;
