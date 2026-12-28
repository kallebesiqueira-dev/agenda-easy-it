import type { ReactNode } from "react";
export default function FoldSend(props: {
  onSend?: () => Promise<unknown> | unknown; onSuccess?: () => void; onError?: (error: unknown) => void;
  label?: string; pendingLabel?: string; successLabel?: string; retryLabel?: string;
  background?: string; color?: string; successColor?: string; errorColor?: string;
  width?: number; height?: number; radius?: number; foldDuration?: number; flightDuration?: number; resetDelay?: number;
  disabled?: boolean; className?: string;
}): ReactNode;
