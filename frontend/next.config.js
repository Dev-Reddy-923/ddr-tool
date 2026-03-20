const path = require("path");

/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next 16 defaults to Turbopack; custom webpack config requires this.
  turbopack: {},
  webpack: (config) => {
    // Keep CRA's "@/..." alias behavior.
    config.resolve.alias = config.resolve.alias || {};
    config.resolve.alias["@"] = path.resolve(__dirname, "src");
    return config;
  },
};

module.exports = nextConfig;

