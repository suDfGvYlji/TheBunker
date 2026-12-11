import Link from "next/link";
import type { ReactNode } from "react";
import { NewYearFrame } from "./new-year-frame";

export function Shell({ children, rulesControl }: { children: ReactNode; rulesControl?: ReactNode }) {
  return (
    <NewYearFrame innerPage>
      <header className="site-header">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">✳</span>
          Бункер
        </Link>
        {rulesControl ?? (
          <Link className="header-link" href="/rules" target="_blank" rel="noreferrer">
            Правила игры
          </Link>
        )}
      </header>
      <main className="site-main">{children}</main>
    </NewYearFrame>
  );
}
