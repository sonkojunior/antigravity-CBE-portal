/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Vercel's free tier caps request bodies at ~4.5 MB; evidence uploads are limited to 4 MB.
  experimental: { serverActions: { bodySizeLimit: '4mb' } },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}
export default nextConfig
