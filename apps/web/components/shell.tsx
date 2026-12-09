import Link from "next/link";
import type { ThemeId } from "@bunker/shared";

export function Shell({ children, theme = "wasteland" }: { children: React.ReactNode; theme?: ThemeId }) {
  return (
    <div className="shell" data-theme={theme}>
      <header className="site-header">
        <div className="container flex items-center justify-between gap-4">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">✳</span>
            Бункер
          </Link>
          <Link className="header-link" href="/#rules">Правила игры</Link>
        </div>
      </header>
      <main className="container site-main">{children}</main>
      <footer className="site-footer">
        <div className="container">Бункер · онлайн-игра для компании</div>
      </footer>
    </div>
  );
}
