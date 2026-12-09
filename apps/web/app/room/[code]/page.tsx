import Link from "next/link";
import { roomCodeSchema } from "@bunker/shared";
import { RoomScreen } from "../../../components/room-screen";
import { Shell } from "../../../components/shell";

export const metadata = { title: "Комната · Бункер" };

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const roomCode = roomCodeSchema.safeParse((await params).code);
  if (!roomCode.success) {
    return (
      <Shell>
        <div className="narrow panel form-panel">
          <h1>Некорректный код комнаты</h1>
          <p className="muted">Проверьте ссылку или введите код на главной.</p>
          <Link className="button secondary" href="/">На главную</Link>
        </div>
      </Shell>
    );
  }
  return <RoomScreen key={roomCode.data} code={roomCode.data} />;
}
