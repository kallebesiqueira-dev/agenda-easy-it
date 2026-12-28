import type { ReactNode } from "react";
export type JellyItem = { value: string; label: string; icon?: ReactNode; disabled?: boolean };
export default function JellyRadio(props: {
  items?: JellyItem[]; value?: string; defaultValue?: string; onChange?: (value: string, index: number) => void;
  chipColor?: string; activeColor?: string; textColor?: string; activeTextColor?: string; size?: "sm" | "md" | "lg";
  gap?: number; radius?: number; swell?: number; barge?: number; shrink?: number; jelly?: number; bounce?: number;
  disabled?: boolean; ariaLabel?: string; className?: string;
}): ReactNode;
