const path = require('path')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // a new deploy changes the code behind cached API answers: the browser cache is keyed on it
  env: {
    NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now()),
  },
  serverExternalPackages: ['exceljs', 'pdf-lib'],
  turbopack: {
    root: path.resolve(__dirname),
  },
}

module.exports = nextConfig
