import type { ReactNode } from "react";
export type RelayAgent = { id: string; name: string; task?: string; color?: string; icon?: ReactNode; disabled?: boolean };
export default function AgentRelay(props: {
  agents?: RelayAgent[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; label?: string;
  width?: number | string; spacing?: number; duration?: number; showTasks?: boolean; colored?: boolean; disabled?: boolean;
  className?: string; ariaLabel?: string;
}): ReactNode;
