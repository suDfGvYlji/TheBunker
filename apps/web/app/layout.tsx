import type { Metadata } from "next";
import "./globals.css";
import "./new-year-game.css";

export const metadata: Metadata = {
  title: "Бункер — игра на выживание",
  description: "Русскоязычная онлайн-игра для компании. Раскрывайте карты, убеждайте друг друга и решайте, кто попадёт в бункер.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
