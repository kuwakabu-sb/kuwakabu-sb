import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "クワカブSB | KUWAKABU SELL & BUY",
  description: "クワガタ・カブトムシ専門の売買サイト",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
