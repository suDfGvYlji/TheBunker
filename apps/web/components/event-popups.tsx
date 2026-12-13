"use client";

import type { RoomEvent } from "@bunker/shared";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

const popupDurationMs = 4500;
const visibleLimit = 4;

type Popup = RoomEvent & { key: string };

export function EventPopups({ events }: { events: RoomEvent[] }) {
  const lastSeen = useRef<number | undefined>(undefined);
  const [popups, setPopups] = useState<Popup[]>([]);

  useEffect(() => {
    const newest = events.at(-1)?.id;
    if (newest === undefined) return;
    if (lastSeen.current === undefined) {
      lastSeen.current = newest;
      return;
    }
    if (newest <= lastSeen.current) return;
    const seen = lastSeen.current;
    lastSeen.current = newest;
    const fresh = events.filter((entry) => entry.id > seen);
    if (fresh.length === 0) return;
    setPopups((current) => [
      ...current,
      ...fresh.map((entry) => ({ ...entry, key: `event-${entry.id}` })),
    ].slice(-visibleLimit));
  }, [events]);

  const dismiss = useCallback((key: string) => {
    setPopups((current) => current.filter((entry) => entry.key !== key));
  }, []);

  return (
    <div
      className="ny-event-popups"
      aria-live="polite"
      aria-relevant="additions"
      style={{ "--popup-duration": `${popupDurationMs}ms` } as CSSProperties}
    >
      <ol>
        {popups.map((entry) => <PopupItem key={entry.key} entry={entry} onDismiss={dismiss} />)}
      </ol>
    </div>
  );
}

function PopupItem({ entry, onDismiss }: { entry: Popup; onDismiss: (key: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(entry.key), popupDurationMs);
    return () => window.clearTimeout(timer);
  }, [entry.key, onDismiss]);

  return (
    <li className="ny-event-popup">
      <div className="ny-event-popup-head">
        <span className="ny-event-popup-kind">{entry.category}</span>
        {entry.round ? <span className="ny-event-popup-round">Раунд {entry.round}</span> : null}
        <button
          type="button"
          className="ny-event-popup-close"
          aria-label="Закрыть уведомление"
          onClick={() => onDismiss(entry.key)}
        >
          ×
        </button>
      </div>
      <p>{entry.message}</p>
    </li>
  );
}
