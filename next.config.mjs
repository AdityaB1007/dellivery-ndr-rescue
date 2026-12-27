export default {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' }
    ] }];
  },
  async rewrites() {
    return [{ source: '/', destination: '/index.html' }, { source: '/ops', destination: '/index.html' }, { source: '/setup', destination: '/index.html' }, { source: '/chat/:token', destination: '/index.html' }, { source: '/demo/:token', destination: '/index.html' }];
  }
};
