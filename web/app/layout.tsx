import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

// Barlow: chữ kiểu bảng giờ tàu, số có độ rộng đều. Barlow Condensed cho số lớn và tiêu đề.
const sans = Barlow({ subsets: ["latin"], variable: "--font-sans", weight: ["400", "500", "600", "700"] });
const cond = Barlow_Condensed({ subsets: ["latin"], variable: "--font-cond", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: "QMS Pulse",
  description: "Live block timing for the QMS chain, and cover that pays out when blocks stall.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${cond.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
