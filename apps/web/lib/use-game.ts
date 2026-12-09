"use client";

import type { PlayerView } from "@bunker/shared";
import { useState } from "react";
import { useSocket } from "./use-socket";

export function useGame(code: string) {
  const [view, setView] = useState<PlayerView>();
  const socket = useSocket(code, setView);
  return { view, ...socket };
}
