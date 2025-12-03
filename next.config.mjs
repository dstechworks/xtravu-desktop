/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  trailingSlash: true,
  assetPrefix: "./",       // ✅ IMPORTANT for Electron
  basePath: "",            // ✅ Ensure no leading slash

  experimental: {
    optimizePackageImports: ["@supabase/supabase-js"],
    turbo: false
  },

  swcMinify: true,

  webpack: (config, { isServer }) => {
    config.optimization.splitChunks.cacheGroups = {
      ...config.optimization.splitChunks.cacheGroups,
      supabase: {
        test: /[\\/]node_modules[\\/]@supabase[\\/]/,
        name: "supabase",
        priority: 10,
        reuseExistingChunk: true
      }
    };
    return config;
  }
};

export default nextConfig;
