import type { ReactNode } from "react";
import { NewYearDecor } from "./new-year-decor";

export function NewYearFrame({ children, innerPage = false }: { children: ReactNode; innerPage?: boolean }) {
  return (
    <div className={innerPage ? "ny shell" : "ny"}>
      <div className="ny-canvas">
        <NewYearDecor />
        <div className="ny-content">{children}</div>
      </div>
    </div>
  );
}
