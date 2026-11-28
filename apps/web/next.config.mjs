/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: the whole experience is client-side, so it deploys to any
  // static host (Cloudflare Pages, GitHub Pages, S3) with no server runtime.
  output: 'export',
  images: { unoptimized: true },
  transpilePackages: [
    '@roccovision/timeline',
    '@roccovision/geospatial',
    '@roccovision/vision',
    '@roccovision/credits',
  ],
  reactStrictMode: true,
};

export default nextConfig;
