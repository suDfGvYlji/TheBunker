import Link from "next/link";
import { defaultTheme, type ThemeId } from "@bunker/shared";
import { NewYearFrame } from "./new-year-frame";

export function Shell({ children, theme = defaultTheme }: { children: React.ReactNode; theme?: ThemeId }) {
  return (
    <NewYearFrame theme={theme}>
      <header className="site-header">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">✳</span>
          Бункер
        </Link>
        <Link className="header-link" href="/#rules">Правила игры</Link>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">Разработчики: dd4rky &amp; spe1l</footer>
    </NewYearFrame>
  );
}
