import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Haqdaar · Road accident claims",
    short_name: "Haqdaar",
    description: "Prepare your road accident compensation claim in English or Hindi.",
    start_url: "/",
    scope: "/",
    background_color: "#fffcf5",
    theme_color: "#fffcf5",
    display: "standalone",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
