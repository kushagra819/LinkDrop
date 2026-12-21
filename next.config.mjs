export default {
  poweredByHeader: false,
  experimental: { cpus: 3, serverActions: { bodySizeLimit: "5mb" } },
  async headers() {
    return [{source:'/:path*', headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Content-Security-Policy',value:"object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"},
      {key:'Cross-Origin-Opener-Policy',value:'same-origin'},
      {key:'Cross-Origin-Resource-Policy',value:'same-origin'},
      {key:'X-DNS-Prefetch-Control',value:'off'},
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}
    ]}];
  }
};
