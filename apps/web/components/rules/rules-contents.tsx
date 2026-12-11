"use client";

import { useEffect, useRef, useState } from "react";

type Section = { id: string; title: string };

export function RulesContents({ sections }: { sections: Section[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  const mobile = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const headings = sections.flatMap(({ id }) => {
      const element = document.getElementById(id);
      return element ? [{ id, element }] : [];
    });
    let frame: number | undefined;

    function update() {
      frame = undefined;
      const marker = Math.min(120, window.innerHeight * 0.25);
      const visible = headings.findLast(({ element }) => element.getBoundingClientRect().top <= marker);
      setActive(visible?.id ?? headings[0]?.id);
    }

    function scheduleUpdate() {
      frame ??= window.requestAnimationFrame(update);
    }

    const chapters = headings[0]?.element.parentElement;
    const resize = new ResizeObserver(scheduleUpdate);
    if (chapters) resize.observe(chapters);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    scheduleUpdate();

    return () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [sections]);

  function links(onNavigate?: () => void) {
    return (
      <ol className="rules-toc-list">
        {sections.map(({ id, title }) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === active ? "location" : undefined} onClick={onNavigate}>
              {title}
            </a>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <aside className="rules-toc">
      <nav className="panel rules-toc-desktop" aria-label="Содержание правил">
        <p>Содержание</p>
        {links()}
      </nav>
      <details className="panel rules-toc-mobile" ref={mobile}>
        <summary>Содержание</summary>
        <nav aria-label="Содержание правил">
          {links(() => {
            if (mobile.current) mobile.current.open = false;
          })}
        </nav>
      </details>
    </aside>
  );
}
