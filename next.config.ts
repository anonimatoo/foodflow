import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  logging: { serverFunctions: false, incomingRequests: { ignore: [/^\/api\/mercado-pago\//, /^\/pedido\//, /^\/api\/whatsapp\//, /^\/api\/internal\//] } },
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
      ],
    }];
  },
};
export default config;
