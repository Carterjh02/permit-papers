const nextConfig = {
  poweredByHeader: false,
  // Keep Node-only ExcelJS and OCR dependencies out of the browser/bundler.
  serverExternalPackages: ["exceljs", "@google-cloud/vision"],
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      ] },
      { source: "/dashboard/:path*", headers: [{key:"Cache-Control",value:"private, no-store"}] },
      { source: "/master/:path*", headers: [{key:"Cache-Control",value:"private, no-store"}] },
      { source: "/api/:path*", headers: [{key:"Cache-Control",value:"private, no-store"}] },
      { source: "/workbook-preview/:path*", headers: [{key:"Cache-Control",value:"private, no-store"}] },
    ];
  },
  images: {
    remotePatterns: [
      // Existing pattern for company logos
      {
        protocol: "https",
        hostname: "ednxswgrxrtamljupapf.supabase.co",
        pathname: "/storage/v1/object/sign/company-logos/**",
      },

      // NEW pattern for snippet previews (public bucket)
      {
        protocol: "https",
        hostname: "ednxswgrxrtamljupapf.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        protocol: "https",
        hostname: "ednxswgrxrtamljupapf.supabase.co",
        pathname: "/storage/v1/object/sign/**",
      }      
    ],
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },

  turbopack: {},
};

export default nextConfig;
