import type { TeacherRoomState } from "./types";

export const TEACHER_ROOM_KEY = "prophets-or-princesses.teacher-room";
export const STUDENT_SESSION_KEY = "prophets-or-princesses.student-session";

export type StoredStudent = {
  roomCode: string;
  participantId: string;
  nickname: string;
  token: string;
  joinToken: string;
  submittedAnswer?: string | null;
  submittedConfidence?: number | null;
  roundIndex?: number | null;
};

type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStore(): KeyValueStore | null {
  return typeof window === "undefined" ? null : window.localStorage;
}

export function saveTeacherRoom(state: TeacherRoomState, storage: KeyValueStore | null = browserStore()): void {
  storage?.setItem(TEACHER_ROOM_KEY, JSON.stringify(state));
}

export function clearTeacherRoom(storage: KeyValueStore | null = browserStore()): void {
  storage?.removeItem(TEACHER_ROOM_KEY);
}

export function readTeacherRoom(storage: KeyValueStore | null = browserStore()): TeacherRoomState | null {
  const raw = storage?.getItem(TEACHER_ROOM_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as TeacherRoomState;
    if (!value || typeof value.roomCode !== "string" || !/^\d{6}$/.test(value.roomCode)) return null;
    if (!Array.isArray(value.questions) || value.questions.length === 0 || value.questions.some((question) => !question?.correctAnswer)) return null;
    if (!value.phase || !value.settings) return null;
    return {
      ...value,
      participants: Array.isArray(value.participants) ? value.participants : [],
      submissions: Array.isArray(value.submissions) ? value.submissions : [],
      joinTokens: value.joinTokens && typeof value.joinTokens === "object" ? value.joinTokens : {},
      reveal: value.reveal ?? null,
      questionStartedAt: value.questionStartedAt ?? null
    };
  } catch {
    return null;
  }
}

export function saveStudentSession(session: StoredStudent, storage: KeyValueStore | null = browserStore()): void {
  storage?.setItem(STUDENT_SESSION_KEY, JSON.stringify(session));
}

export function clearStudentSession(storage: KeyValueStore | null = browserStore()): void {
  storage?.removeItem(STUDENT_SESSION_KEY);
}

export function readStudentSession(storage: KeyValueStore | null = browserStore()): StoredStudent | null {
  const raw = storage?.getItem(STUDENT_SESSION_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as StoredStudent;
    if (!value || !/^\d{6}$/.test(value.roomCode || "")) return null;
    if (!value.participantId || !value.nickname || !value.joinToken || value.joinToken.length < 8) return null;
    return {
      roomCode: value.roomCode,
      participantId: value.participantId,
      nickname: value.nickname,
      token: value.token || "🏎️",
      joinToken: value.joinToken,
      submittedAnswer: typeof value.submittedAnswer === "string" ? value.submittedAnswer : null,
      submittedConfidence: typeof value.submittedConfidence === "number" ? value.submittedConfidence : null,
      roundIndex: typeof value.roundIndex === "number" ? value.roundIndex : null
    };
  } catch {
    return null;
  }
}
