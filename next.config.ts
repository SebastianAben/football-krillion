import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  allowedDevOrigins: [
    "100.71.106.126",
    "sebastians-macbook-air",
    "*.ts.net",
    "**.ts.net",
    "192.168.0.101",
    "*.local",
  ],
};

export default nextConfig;
