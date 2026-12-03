import { describe, expect, it } from "vitest";
import { mockQuestions } from "../lib/game/mock-data";
import { applyNetworkMessage, createTeacherRoomState, teacherRoomReducer, toPublicRoomState } from "../lib/classroom/room-state";
import { messageAllowedForRole, parseRoomMessage } from "../lib/classroom/room-messages";
import { actionChannelName, stateChannelName, SupabaseRoomTransport, type RoomChannel } from "../lib/classroom/supabase-room-transport";
import { readStudentSession, readTeacherRoom, saveStudentSession, saveTeacherRoom, type StoredStudent } from "../lib/classroom/room-persistence";
import { LocalRoomTransport } from "../lib/classroom/local-room-transport";
import type { RoomMessage } from "../lib/classroom/types";

const alice = { id: "alice", nickname: "Alice", token: "🏎️", score: 0, streak: 0, joinedAt: 1, connected: true };
const token = "alice-token-1";

function memoryStore() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); }
  };
}

function fakeChannels() {
  const sent: Array<{ name: string; event: string; payload: unknown; via: "socket" | "http" }> = [];
  const subscribed: string[] = [];
  const channels = new Map<string, Array<{ emit: (event: string, payload: unknown) => void }>>();
  function open(name: string): RoomChannel {
    const handlers = new Map<string, (message: { payload: unknown }) => void>();
    const channel: RoomChannel = {
      on(_type, filter, callback) {
        handlers.set(filter.event, callback);
        return channel;
      },
      subscribe(callback) {
        subscribed.push(name);
        callback("SUBSCRIBED");
        return channel;
      },
      async send(message) {
        sent.push({ name, event: message.event, payload: message.payload, via: "socket" });
      },
      async httpSend(event, payload) {
        sent.push({ name, event, payload, via: "http" });
        return { success: true };
      },
      async unsubscribe() {}
    };
    const entry = { emit: (event: string, payload: unknown) => handlers.get(event)?.({ payload }) };
    channels.set(name, [...(channels.get(name) ?? []), entry]);
    return channel;
  }
  function emit(name: string, event: string, payload: unknown) {
    channels.get(name)?.forEach((channel) => channel.emit(event, payload));
  }
  return { open, sent, emit, subscribed };
}

describe("teacher room recovery", () => {
  it("rejoins the same student and rejects a submission with the wrong token", () => {
    let state = createTeacherRoomState("123456", mockQuestions, 1);
    state = applyNetworkMessage(state, { type: "room_request", roomCode: "123456", joinToken: token, participant: { id: "alice", nickname: "Alice", token: "🏎️" } }, 5);
    state = applyNetworkMessage(state, { type: "room_request", roomCode: "123456", joinToken: token, participant: { id: "alice", nickname: "Alice", token: "👑" } }, 6);
    expect(state.participants).toHaveLength(1);
    expect(state.participants[0].connected).toBe(true);
    expect(state.participants[0].token).toBe("👑");
    state = teacherRoomReducer(state, { type: "start_question" });
    const blocked = applyNetworkMessage(state, { type: "submit_answer", roomCode: "123456", participantId: "alice", answer: "Mulan", confidence: 1, joinToken: "wrong-token" });
    expect(blocked.submissions).toHaveLength(0);
    const scored = applyNetworkMessage(state, { type: "submit_answer", roomCode: "123456", participantId: "alice", answer: mockQuestions[0].correctAnswer, confidence: 10, joinToken: token });
    expect(scored.submissions).toEqual([expect.objectContaining({ answer: mockQuestions[0].correctAnswer, confidence: 10 })]);
  });

  it("restores the teacher room and the student id from browser storage", () => {
    const store = memoryStore();
    let state = createTeacherRoomState("654321", mockQuestions, 1);
    state = applyNetworkMessage(state, { type: "room_request", roomCode: "654321", joinToken: token, participant: { id: "alice", nickname: "Alice", token: "🏎️" } });
    state = teacherRoomReducer(state, { type: "start_question" });
    state = applyNetworkMessage(state, { type: "submit_answer", roomCode: "654321", participantId: "alice", answer: mockQuestions[0].correctAnswer, confidence: 10, joinToken: token });
    state = teacherRoomReducer(state, { type: "reveal_answer" });
    saveTeacherRoom(state, store);
    const restored = readTeacherRoom(store);
    expect(restored?.roomCode).toBe("654321");
    expect(restored?.phase).toBe("reveal");
    expect(restored?.participants[0].score).toBe(2000);
    expect(restored?.questions[0].correctAnswer).toBe(mockQuestions[0].correctAnswer);
    expect(restored?.joinTokens.alice).toBe(token);
    const published = toPublicRoomState(restored!);
    expect(published.question).not.toHaveProperty("correctAnswer");
    expect(published.reveal?.correctAnswer).toBe(mockQuestions[0].correctAnswer);

    const session: StoredStudent = { roomCode: "654321", participantId: "alice", nickname: "Alice", token: "🏎️", joinToken: token };
    saveStudentSession(session, store);
    expect(readStudentSession(store)).toMatchObject(session);
  });
});

describe("room messages", () => {
  it("drops the answer key from an open-question snapshot", () => {
    let state = createTeacherRoomState("123456", mockQuestions, 1);
    state = teacherRoomReducer(state, { type: "student_joined", participant: alice });
    state = teacherRoomReducer(state, { type: "start_question" });
    const leaked = { ...toPublicRoomState(state), question: { ...toPublicRoomState(state).question, correctAnswer: "secret" } };
    const parsed = parseRoomMessage({ type: "room_state_updated", roomCode: "123456", state: leaked });
    expect(parsed?.type).toBe("room_state_updated");
    if (parsed?.type === "room_state_updated") {
      expect(parsed.state.question).not.toHaveProperty("correctAnswer");
      expect(parsed.state.reveal).toBeNull();
    }
    expect(messageAllowedForRole(parsed!, "student")).toBe(true);
    expect(messageAllowedForRole(parsed!, "teacher")).toBe(false);
  });
});

describe("supabase room transport", () => {
  it("sends state and answers on separate channels and ignores a spoofed answer inside a state event", async () => {
    const channels = fakeChannels();
    const teacher = new SupabaseRoomTransport("teacher", channels.open);
    const student = new SupabaseRoomTransport("student", channels.open);
    const teacherMessages: RoomMessage[] = [];
    const studentMessages: RoomMessage[] = [];
    teacher.subscribe((message) => teacherMessages.push(message));
    student.subscribe((message) => studentMessages.push(message));
    await teacher.connect("123456", "teacher");
    await student.connect("123456", "student");

    teacher.send({ type: "room_state_updated", roomCode: "123456", state: toPublicRoomState(createTeacherRoomState("123456", mockQuestions, 1)) });
    student.send({ type: "submit_answer", roomCode: "123456", participantId: "student-1", answer: "Prophet", confidence: 4, joinToken: "student-token" });
    expect(channels.sent.map((entry) => [entry.name, entry.event, entry.via])).toEqual([
      [stateChannelName("123456"), "room_state_updated", "socket"],
      [actionChannelName("123456"), "submit_answer", "http"]
    ]);
    expect(channels.subscribed.filter((name) => name === actionChannelName("123456"))).toHaveLength(1);
    expect(channels.subscribed.filter((name) => name === stateChannelName("123456"))).toHaveLength(2);

    channels.emit(stateChannelName("123456"), "room_state_updated", {
      type: "submit_answer",
      roomCode: "123456",
      participantId: "student-1",
      answer: "Prophet",
      confidence: 4,
      joinToken: "student-token"
    });
    expect(studentMessages).toHaveLength(0);
    expect(teacherMessages).toHaveLength(0);

    const publicState = toPublicRoomState(teacherRoomReducer(createTeacherRoomState("123456", mockQuestions, 1), { type: "start_question" }));
    channels.emit(stateChannelName("123456"), "room_state_updated", {
      type: "room_state_updated",
      roomCode: "123456",
      state: { ...publicState, question: { ...publicState.question, correctAnswer: "secret" } }
    });
    expect(studentMessages).toHaveLength(1);
    expect(JSON.stringify(studentMessages[0])).not.toContain("secret");
    expect(teacherMessages).toHaveLength(0);
  });
});

describe("local room transport", () => {
  it("delivers a public snapshot to another local transport and hides the answer key", async () => {
    const teacher = new LocalRoomTransport("teacher");
    const student = new LocalRoomTransport("student");
    const received: RoomMessage[] = [];
    student.subscribe((message) => received.push(message));
    await teacher.connect("246810", "teacher");
    await student.connect("246810", "student");
    let state = createTeacherRoomState("246810", mockQuestions, 1);
    state = teacherRoomReducer(state, { type: "start_question" });
    teacher.send({ type: "room_state_updated", roomCode: "246810", state: toPublicRoomState(state) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(received).toHaveLength(1);
    expect(JSON.stringify(received[0])).not.toContain("\"correctAnswer\"");
    teacher.send({ type: "submit_answer", roomCode: "246810", participantId: "alice", answer: "Mulan", confidence: 3, joinToken: "alice-token-1" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(received).toHaveLength(1);
    teacher.disconnect();
    student.disconnect();
  });
});
