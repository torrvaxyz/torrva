import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

// Install metadata with the owner's square tile (black ground, lime mark).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND.name}: ${BRAND.slogan.replace(/\.$/, "")}`,
    short_name: BRAND.name,
    description: `Quote tickets for stock-token swaps on ${BRAND.chainName}.`,
    start_url: "/",
    display: "standalone",
    background_color: "#0f1112",
    theme_color: "#0f1112",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
