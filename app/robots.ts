import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: ["/dashboard", "/api/", "/login", "/r/"],
      },
      {
        userAgent: [
          "OAI-SearchBot",
          "ChatGPT-User",
          "GPTBot",
          "PerplexityBot",
          "Google-Extended",
          "ClaudeBot",
          "Applebot-Extended",
        ],
        disallow: ["/dashboard", "/api/", "/login", "/r/"],
      },
    ],
    host: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  };
}
