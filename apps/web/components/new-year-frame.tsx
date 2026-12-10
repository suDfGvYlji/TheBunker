import type { ThemeId } from "@bunker/shared";
import type { ReactNode } from "react";
import { NewYearDecor } from "./new-year-decor";

export function NewYearFrame({ children, theme }: { children: ReactNode; theme?: ThemeId }) {
  return (
    <div className={theme ? "ny shell" : "ny"} data-theme={theme}>
      <div className="ny-canvas">
        <NewYearDecor />
        <div className="ny-content">{children}</div>
      </div>
    </div>
  );
}
