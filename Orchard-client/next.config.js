/** @type {import('next').NextConfig} */
const nextConfig = {
  // Enable standalone output for Docker
  output: 'standalone',

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },

  webpack: (config) => {
    // Handle canvas for pdfjs-dist
    config.resolve.alias.canvas = false;
    return config;
  },
};

module.exports = nextConfig;




