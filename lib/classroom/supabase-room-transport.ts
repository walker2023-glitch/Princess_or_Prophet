import type { RoomMessage, RoomRole, RoomTransport } from "./types";
import { messageAllowedForRole, parseRoomMessage } from "./room-messages";

export function stateChannelName(roomCode: string): string {
  return `classroom-room:${roomCode}:state`;
}

export function actionChannelName(roomCode: string): string {
  return `classroom-room:${roomCode}:actions`;
}

export type RoomChannel = {
  on(type: "broadcast", filter: { event: string }, callback: (message: { payload: unknown }) => void): RoomChannel;
  subscribe(callback: (status: string, error?: Error) => void): RoomChannel;
  send(message: { type: "broadcast"; event: string; payload: unknown }): Promise<unknown>;
  httpSend?(event: string, payload: unknown): Promise<{ success: boolean; status?: number; error?: string }>;
  unsubscribe(): Promise<unknown>;
};

const teacherEvents = ["room_request", "submit_answer", "student_left"];
const studentEvents = ["room_state_updated"];

function waitUntilSubscribed(channel: RoomChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    channel.subscribe((status, error) => {
      if (settled) return;
      if (status === "SUBSCRIBED") {
        settled = true;
        resolve();
        return;
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        settled = true;
        reject(error instanceof Error ? error : new Error(`Could not join the classroom channel (${status}).`));
      }
    });
  });
}

export class SupabaseRoomTransport implements RoomTransport {
  private stateChannel: RoomChannel | null = null;
  private actionChannel: RoomChannel | null = null;
  private roomCode = "";
  private listeners = new Set<(message: RoomMessage) => void>();

  constructor(private readonly role: RoomRole, private readonly openChannel: (name: string) => RoomChannel) {}

  async connect(roomCode: string, _participantId: string): Promise<void> {
    this.disconnect();
    this.roomCode = roomCode;
    const stateChannel = this.openChannel(stateChannelName(roomCode));
    const actionChannel = this.openChannel(actionChannelName(roomCode));
    this.stateChannel = stateChannel;
    this.actionChannel = actionChannel;
    if (this.role === "teacher") {
      teacherEvents.forEach((event) => actionChannel.on("broadcast", { event }, (message) => this.deliver(message.payload)));
      await Promise.all([waitUntilSubscribed(stateChannel), waitUntilSubscribed(actionChannel)]);
      return;
    }

    // Joining a private channel requires a SELECT policy. Anon has no SELECT on the
    // actions topic, so students must not subscribe to it. They send with httpSend,
    // which checks the INSERT policy and does not deliver other students' messages.
    studentEvents.forEach((event) => stateChannel.on("broadcast", { event }, (message) => this.deliver(message.payload)));
    await waitUntilSubscribed(stateChannel);
  }

  disconnect(): void {
    void this.stateChannel?.unsubscribe();
    void this.actionChannel?.unsubscribe();
    this.stateChannel = null;
    this.actionChannel = null;
    this.roomCode = "";
  }

  send(message: RoomMessage): void {
    const parsed = parseRoomMessage(message);
    if (!parsed || parsed.roomCode !== this.roomCode) return;
    if (parsed.type !== "room_state_updated" && this.role === "student") {
      const channel = this.actionChannel;
      if (!channel?.httpSend) return;
      void channel.httpSend(parsed.type, parsed).catch(() => undefined);
      return;
    }
    const channel = parsed.type === "room_state_updated" ? this.stateChannel : this.actionChannel;
    void channel?.send({ type: "broadcast", event: parsed.type, payload: parsed });
  }

  subscribe(listener: (message: RoomMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private deliver(payload: unknown): void {
    const parsed = parseRoomMessage(payload);
    if (!parsed || parsed.roomCode !== this.roomCode || !messageAllowedForRole(parsed, this.role)) return;
    this.listeners.forEach((listener) => listener(parsed));
  }
}
