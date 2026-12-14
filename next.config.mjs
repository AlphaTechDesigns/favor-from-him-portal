/** @type {import('next').NextConfig} */

// Where the public form may be framed. Wix renders "Embed a site" / HTML
// iframes from *.filesusr.com, the editor preview from *.wix.com / *.wixsite.com.
const FORM_FRAME_ANCESTORS = [
  "'self'",
  "https://www.favorfromhim.org",
  "https://favorfromhim.org",
  "https://*.wixsite.com",
  "https://*.wix.com",
  "https://*.filesusr.com",
  "https://*.wixstudio.com",
  ...(process.env.EXTRA_FRAME_ANCESTORS ? process.env.EXTRA_FRAME_ANCESTORS.split(" ") : []),
].join(" ");

const common = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Public form: frameable by the Wix site only.
        source: "/apply/:path*",
        headers: [...common, { key: "Content-Security-Policy", value: `frame-ancestors ${FORM_FRAME_ANCESTORS};` }],
      },
      {
        // Everything else (portal, API): never frameable.
        source: "/((?!apply).*)",
        headers: [
          ...common,
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none';" },
        ],
      },
    ];
  },
};

export default nextConfig;
