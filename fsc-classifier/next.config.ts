import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep pdf-parse / pdfjs-dist as runtime externals so pdfjs can locate its
  // pdf.worker.mjs alongside pdf.mjs in node_modules. Bundling breaks the
  // relative path it uses to find the worker.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
};

export default nextConfig;
