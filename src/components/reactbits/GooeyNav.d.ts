import type { CSSProperties, ReactNode } from "react";
export interface GooeyItem { label: string; href?: string; icon?: ReactNode }
export default function GooeyNav(props: {
  items: GooeyItem[]; initialActiveIndex?: number; activeIndex?: number; onChange?: (index: number, item: GooeyItem) => void;
  theme?: "dark" | "light"; color?: string; activeTextColor?: string; colors?: string[]; size?: "sm" | "md" | "lg"; frame?: boolean;
  animationTime?: number; particleCount?: number; timeVariance?: number; spread?: number; gooeyness?: number; wobble?: number;
  hoverEffect?: boolean; className?: string; style?: CSSProperties;
}): ReactNode;
