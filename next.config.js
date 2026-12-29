const pages = process.env.RPINSIGHT_PAGES === '1';
const basePath = pages ? '/RPInSight' : '';

const server = {
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)',
          },
        ],
      },
    ];
  },
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  basePath,
  env: {
    NEXT_PUBLIC_RPINSIGHT_BASE_PATH: basePath,
    NEXT_PUBLIC_RPINSIGHT_PAGES: pages ? '1' : '0',
  },
  ...(pages ? { output: 'export', trailingSlash: true, images: { unoptimized: true } } : server),
  webpack: (config) => {
    config.module.rules.push({
      test: /\.geojson$/,
      use: ['json-loader'],
      type: 'javascript/auto'
    });

    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
    };

    return config;
  },
};

module.exports = nextConfig;
