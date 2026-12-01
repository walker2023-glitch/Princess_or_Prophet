import type { PublicRoomState, RoomMessage, RoomTransport } from "./types";

const CHANNEL_PREFIX = "prophets-or-princesses:local-room:";
const SNAPSHOT_PREFIX = "prophets-or-princesses:local-room-snapshot:";

function snapshotKey(roomCode: string): string {
  return SNAPSHOT_PREFIX + roomCode;
}

export function readLocalRoomSnapshot(roomCode: string): PublicRoomState | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(snapshotKey(roomCode));
  return raw ? (JSON.parse(raw) as PublicRoomState) : null;
}

export class LocalRoomTransport implements RoomTransport {
  private channel: BroadcastChannel | null = null;
  private roomCode = "";
  private listeners = new Set<(message: RoomMessage) => void>();

  async connect(roomCode: string, participantId: string): Promise<void> {
    this.disconnect();
    this.roomCode = roomCode;

    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      throw new Error("This local classroom prototype requires a browser with BroadcastChannel support.");
    }

    this.channel = new BroadcastChannel(CHANNEL_PREFIX + roomCode);
    this.channel.onmessage = (event: MessageEvent<RoomMessage>) => {
      if (event.data?.roomCode === this.roomCode) {
        this.listeners.forEach((listener) => listener(event.data));
      }
    };

    this.send({
      type: "room_request",
      roomCode,
      participant: { id: participantId, nickname: "", token: "" }
    });
  }

  disconnect(): void {
    this.channel?.close();
    this.channel = null;
    this.roomCode = "";
  }

  send(message: RoomMessage): void {
    if (message.type === "room_state_updated" && typeof window !== "undefined") {
      window.localStorage.setItem(snapshotKey(message.roomCode), JSON.stringify(message.state));
    }
    this.channel?.postMessage(message);
  }

  subscribe(listener: (message: RoomMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

