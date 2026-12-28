import type { NextConfig } from "next";

/** Headers de segurança aplicados a todas as rotas. */
const securityHeaders = [
  // Força HTTPS por 2 anos (inclui subdomínios)
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Impede o site de ser embutido em iframes (clickjacking)
  { key: "X-Frame-Options", value: "DENY" },
  // Browser não "adivinha" content-type (bloqueia SVG/HTML disfarçados)
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Não vaza URLs internas (tokens de cancelamento!) em links externos
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Desliga APIs sensíveis que o app não usa
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Default ".next". Permette di reindirizzare l'output (es. quando la cache
  // locale si corrompe su Windows) senza toccare il deploy: NEXT_DIST_DIR non è
  // impostato in produzione.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    qualities: [75, 90],
    // AVIF/WebP + srcset responsive generati da Vercel (Android/iOS scaricano
    // versioni piccole invece dei PNG originali)
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      { source: "/dashboard", destination: "/app" },
      { source: "/dashboard/:path*", destination: "/app/:path*" },
    ];
  },
};

export default nextConfig;
