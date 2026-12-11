export async function checkRoom(code: string, signal?: AbortSignal): Promise<boolean> {
  const timeout = AbortSignal.timeout(5000);
  const response = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (response.status === 204) return true;
  if (response.status === 404) return false;
  throw new Error("Не удалось проверить комнату. Попробуйте ещё раз.");
}
