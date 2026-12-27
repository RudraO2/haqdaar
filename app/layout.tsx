import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/lora";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";
import { Preferences } from "@/components/shared";

export const metadata: Metadata = {
  title: "Haqdaar · Road accident compensation",
  description:
    "Talk or type in your own language to prepare a road accident claim, check documents and track deadlines in India.",
  icons: { apple: "/icon-192.png", icon: "/mark.svg" },
};
export const viewport: Viewport = { themeColor: "#fffcf5" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN">
      <body>
        <Preferences>{children}</Preferences>
      </body>
    </html>
  );
}
