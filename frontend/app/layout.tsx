import type { Metadata } from "next";
import "./globals.css";
import { TourHost } from "@/components/TourHost";

export const metadata: Metadata = {
  title: "GrowthPilot AI",
  description: "Your Intelligent Business Growth Engine.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <TourHost />
      </body>
    </html>
  );
}
