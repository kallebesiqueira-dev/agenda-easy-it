import type { CSSProperties, ReactNode } from "react";
export type RingItem = { src: string; alt: string; title?: string; subtitle?: string };
export default function CircularCarousel(props: {
  items?: RingItem[]; preset?: "cylinder" | "orbit" | "wheel" | "panorama"; intro?: "assemble" | "rise" | "spin" | "none";
  cardWidth?: number; aspectRatio?: number; gap?: number; cornerRadius?: number; tilt?: number; perspective?: number;
  autoplay?: "drift" | "step" | "off"; speed?: number; fade?: number; fadeColor?: string; captions?: boolean; parallax?: number; stretch?: number; depthFade?: number; innerShade?: number;
  onItemClick?: (item: RingItem, index: number) => void; className?: string; style?: CSSProperties;
}): ReactNode;
