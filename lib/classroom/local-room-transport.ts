import { messageAllowedForRole, parseRoomMessage } from "./room-messages";
import type { PublicRoomState, RoomMessage, RoomRole, RoomTransport } from "./types";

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

  constructor(private readonly role: RoomRole) {}

  async connect(roomCode: string, _participantId: string): Promise<void> {
    this.disconnect();
    this.roomCode = roomCode;

    if (typeof BroadcastChannel === "undefined") {
      throw new Error("This local classroom prototype requires a browser with BroadcastChannel support.");
    }

    this.channel = new BroadcastChannel(CHANNEL_PREFIX + roomCode);
    this.channel.onmessage = (event: MessageEvent<unknown>) => {
      const message = parseRoomMessage(event.data);
      if (!message || message.roomCode !== this.roomCode || !messageAllowedForRole(message, this.role)) return;
      this.listeners.forEach((listener) => listener(message));
    };
  }

  disconnect(): void {
    this.channel?.close();
    this.channel = null;
    this.roomCode = "";
  }

  send(message: RoomMessage): void {
    const parsed = parseRoomMessage(message);
    if (!parsed) return;
    if (parsed.type === "room_state_updated" && typeof window !== "undefined") {
      window.localStorage.setItem(snapshotKey(parsed.roomCode), JSON.stringify(parsed.state));
    }
    this.channel?.postMessage(parsed);
  }

  subscribe(listener: (message: RoomMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

