/** @type {import('next').NextConfig} */
export default {
  experimental: {
    serverComponentsExternalPackages: ['@electric-sql/pglite', 'pg', 'exceljs'],
    instrumentationHook: true,
    serverActions: { bodySizeLimit: '12mb' },
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'same-origin' },
      { key: 'Cache-Control', value: 'no-store' },
    ]}];
  },
};
