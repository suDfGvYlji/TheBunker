"use client";

import type { ClientToServerEvents, Command, PlayerView, Reply, ServerToClientEvents } from "@bunker/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { checkRoom } from "./check-room";
import { forgetSession, readSession, saveSession } from "./session";

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type Status = "connecting" | "checking" | "resuming" | "ready" | "offline" | "replaced" | "room-missing";

export function useSocket(code: string, receive: (view: PlayerView | undefined) => void) {
  const socketRef = useRef<GameSocket | null>(null);
  const busyRef = useRef(false);
  const [status, setStatus] = useState<Status>("connecting");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const showMissingRoom = useCallback((message: string) => {
    forgetSession(code);
    receive(undefined);
    setError(message);
    setStatus("room-missing");
  }, [code, receive]);

  useEffect(() => {
    const socket: GameSocket = io(window.location.origin, {
      autoConnect: false,
      path: "/api/socket.io",
      addTrailingSlash: false,
    });
    socketRef.current = socket;
    let active = true;
    let replaced = false;

    socket.on("connect", async () => {
      replaced = false;
      const session = readSession(code);
      setStatus(session ? "resuming" : "checking");
      const socketId = socket.id;
      try {
        if (!session) {
          const exists = await checkRoom(code);
          if (!active || socket.id !== socketId || replaced) return;
          if (exists) {
            setError("");
            setStatus("ready");
          } else {
            showMissingRoom("Комната с таким кодом не найдена.");
          }
          return;
        }

        const reply = await socket.timeout(5000).emitWithAck("resume", session);
        if (!active || socket.id !== socketId || replaced) return;
        if (reply.ok) {
          saveSession(reply.data);
          setError("");
          setStatus("ready");
          return;
        }

        if (reply.code === "room-not-found") {
          showMissingRoom(reply.error);
        } else if (reply.code === "session-expired") {
          forgetSession(code);
          receive(undefined);
          setError(reply.error);
          setStatus("ready");
        } else {
          setError(reply.error);
          setStatus("offline");
        }
      } catch {
        if (active && socket.id === socketId && !replaced) {
          setError(session
            ? "Сервер не подтвердил восстановление связи. Попробуйте подключиться снова."
            : "Не удалось проверить комнату. Попробуйте подключиться снова.");
          setStatus("offline");
        }
      }
    });

    socket.on("view", (view) => {
      if (!replaced && view.code === code) receive(view);
    });

    socket.on("disconnect", () => {
      if (!replaced) setStatus("offline");
    });

    socket.on("connect_error", () => {
      setStatus("offline");
    });

    socket.on("session-replaced", () => {
      replaced = true;
      receive(undefined);
      setStatus("replaced");
      setError("Сеанс открыт на другой вкладке или устройстве.");
      socket.disconnect();
    });

    socket.on("room-closed", () => {
      showMissingRoom("Комната закрыта.");
    });

    socket.connect();

    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, receive, showMissingRoom]);

  function reconnect() {
    const socket = socketRef.current;
    if (!socket) return;
    setError("");
    if (socket.connected) socket.disconnect();
    setStatus("connecting");
    socket.connect();
  }

  async function request<T>(send: (socket: GameSocket) => Promise<Reply<T>>, success?: (data: T) => void) {
    const socket = socketRef.current;
    if (busyRef.current || status !== "ready" || !socket?.connected) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const reply = await send(socket);
      if (socketRef.current !== socket) return;
      if (reply.ok) {
        success?.(reply.data);
      } else if (reply.code === "room-not-found") {
        showMissingRoom(reply.error);
      } else {
        setError(reply.error);
        if (reply.code === "session-expired") {
          forgetSession(code);
          receive(undefined);
        }
      }
    } catch {
      if (socket.connected) setError("Сервер не подтвердил запрос. Проверьте текущее состояние и попробуйте ещё раз.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return {
    status,
    busy,
    error,
    reconnect,
    join: (nickname: string) => request(
      (socket) => socket.timeout(5000).emitWithAck("join", { code, nickname }),
      saveSession,
    ),
    preview: (playerId: string | null) => request((socket) => socket.timeout(5000).emitWithAck("preview", { playerId })),
    send: (command: Command) => request((socket) => socket.timeout(5000).emitWithAck("command", command)),
  };
}
