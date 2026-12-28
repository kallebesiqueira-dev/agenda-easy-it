/**
 * Proxy (ex-middleware, renomeado no Next 16): renova a sessão Supabase a cada
 * requisição e protege as rotas do painel (/app). Rotas públicas de reserva
 * (/[slug]) passam direto.
 */

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function hasPublicSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Site URL do Supabase (produção) devolve o OAuth em "/?code=". Encaminha
  // para o callback neste mesmo host, em vez de mostrar a landing.
  if (pathname === "/" && request.nextUrl.searchParams.get("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  // Sem as chaves públicas o site de marketing continua no ar. O painel
  // exige sessão, então cai no login. Preview da Vercel hoje só tem envs
  // de Production — não pode responder 500 por isso.
  let user: { id: string } | null = null;
  if (hasPublicSupabaseEnv()) {
    try {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              for (const { name, value } of cookiesToSet) {
                request.cookies.set(name, value);
              }
              response = NextResponse.next({ request });
              for (const { name, value, options } of cookiesToSet) {
                response.cookies.set(name, value, options);
              }
            },
          },
        }
      );

      // getUser() valida o token junto ao Supabase Auth (getSession() apenas
      // decodifica o cookie sem validar — nunca usar para autorização).
      const { data } = await supabase.auth.getUser();
      user = data.user;
    } catch {
      user = null;
    }
  }

  const isPanelRoute = pathname.startsWith("/app") || pathname.startsWith("/dashboard");
  const isAuthRoute = pathname === "/login" || pathname === "/signup";

  if (isPanelRoute && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (isAuthRoute && user) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|vtt)$).*)",
  ],
};
