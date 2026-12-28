import type { ReactNode } from "react";
export default function CircularText(props: {
  text: string; spinDuration?: number; onHover?: "slowDown" | "speedUp" | "pause" | "goBonkers" | ""; size?: number; fontSize?: number;
  fontWeight?: number; letterSpacing?: number; color?: string; fill?: boolean; repeat?: number; className?: string; children?: ReactNode;
}): ReactNode;
