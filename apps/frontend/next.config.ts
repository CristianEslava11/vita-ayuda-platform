import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@vita-ayuda/shared'],
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL?.trim();
    if (!backendUrl) return [];

    const url = new URL(backendUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
      throw new Error('BACKEND_URL debe ser el origen HTTP o HTTPS del backend, sin ruta ni credenciales.');
    }

    return [{ source: '/api/:path*', destination: `${url.origin}/api/:path*` }];
  },
};
export default nextConfig;
