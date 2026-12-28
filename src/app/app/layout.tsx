import { cookies } from "next/headers";
import { THEME_COOKIE, THEME_MARK } from "@/lib/panel-theme";

/** Marca o tema escolhido para tudo que fica em /app (ver lib/panel-theme). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const dark = (await cookies()).get(THEME_COOKIE)?.value === "scuro";
  return (
    <>
      <i id={THEME_MARK} hidden data-panel-theme={dark ? "dark" : "light"} suppressHydrationWarning />
      {children}
    </>
  );
}
