import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, Jersey_10 } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import {
  MOTION_COOKIE_NAME,
  THEME_COOKIE_NAME,
  resolveInitialMotionPreference,
  resolveInitialTheme,
} from "@/ui/theme";
import "./globals.css";

const jerseyDisplay = Jersey_10({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--font-display",
  display: "swap",
});

const barlowSans = Barlow_Semi_Condensed({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Football Krillion",
  description:
    "Rarity-based football trivia web game with 64-bit pixel art goal animations, collectible skins, and fair weekly ranked leaderboards.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-visual",
  colorScheme: "dark",
  themeColor: "#070B14",
};

interface RootLayoutProps {
  readonly children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  const cookieStore = await cookies();
  const initialTheme = resolveInitialTheme(
    cookieStore.get(THEME_COOKIE_NAME)?.value
  );
  const initialMotion = resolveInitialMotionPreference(
    cookieStore.get(MOTION_COOKIE_NAME)?.value
  );

  return (
    <html
      lang="en"
      data-theme={initialTheme}
      data-motion={initialMotion === "system" ? undefined : initialMotion}
      className={`${jerseyDisplay.variable} ${barlowSans.variable}`}
      style={{ colorScheme: "dark" }}
    >
      <body className="bg-canvas font-sans text-fg antialiased">
        {children}
      </body>
    </html>
  );
}
