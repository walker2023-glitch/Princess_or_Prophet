import { getSupabaseBrowserClient, isSupabaseConfigured } from "../supabase/client";
import { LocalRoomTransport } from "./local-room-transport";
import { SupabaseRoomTransport, type RoomChannel } from "./supabase-room-transport";
import type { RoomRole, RoomTransport } from "./types";

export function createRoomTransport(role: RoomRole): RoomTransport {
  if (!isSupabaseConfigured()) return new LocalRoomTransport(role);
  return new SupabaseRoomTransport(role, (name) => {
    const client = getSupabaseBrowserClient();
    if (!client) throw new Error("Supabase is not configured.");
    return client.channel(name, { config: { private: true, broadcast: { self: false } } }) as unknown as RoomChannel;
  });
}
