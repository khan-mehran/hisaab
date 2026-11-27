import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { Providers } from "@/components/providers";
import { DEFAULT_ACCENT } from "@/lib/theme";
import "./globals.css";

// Plus Jakarta Sans: friendly, highly legible UI face with clear numerals.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Space Grotesk: the display face for headings.
const grotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hisaab",
  description: "Track salary, expenses and remittances between Qatar and Pakistan.",
  applicationName: "Hisaab",
  // Makes the installed app open full-screen on iOS with a matching status bar.
  appleWebApp: { capable: true, title: "Hisaab", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0918" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // next-themes sets the theme class on <html> before hydration.
    <html
      lang="en"
      // The colour theme; AccentSync (in Providers) swaps in this device's saved choice before first paint.
      data-accent={DEFAULT_ACCENT}
      suppressHydrationWarning
      className={`${jakarta.variable} ${grotesk.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
