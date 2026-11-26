import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const sans = IBM_Plex_Sans_Thai({ variable: "--font-sans", subsets: ["thai", "latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Klung Stock",
  description: "รับเข้า เบิกออก และดูยอดคงเหลือ",
  applicationName: "Klung Stock",
  appleWebApp: { capable: true, title: "Klung Stock", statusBarStyle: "default" },
  // public/logo.png = the logo (transparent) · icon-*.png / apple-touch-icon.png = square app icons on white
  icons: { icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#171717",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // browser extensions (password managers, translators…) add attributes to <html> / <body> before
    // hydration; only these two elements' own attributes are exempt, not their children
    <html lang="th" suppressHydrationWarning className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
