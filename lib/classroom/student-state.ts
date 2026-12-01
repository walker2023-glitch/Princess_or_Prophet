import type { PublicRoomState } from "./types";

export type StudentRoomState = {
  participantId: string;
  nickname: string;
  token: string;
  room: PublicRoomState | null;
  selectedAnswer: string | null;
  confidence: number;
  locked: boolean;
  connected: boolean;
  error: string;
};

export type StudentRoomAction =
  | { type: "initialize"; participantId: string; nickname: string; token: string }
  | { type: "room_state"; room: PublicRoomState }
  | { type: "select_answer"; answer: string }
  | { type: "set_confidence"; confidence: number }
  | { type: "lock_answer" }
  | { type: "set_connected"; connected: boolean }
  | { type: "error"; message: string };

export function createStudentRoomState(participantId: string, nickname: string, token: string): StudentRoomState {
  return { participantId, nickname, token, room: null, selectedAnswer: null, confidence: 5, locked: false, connected: false, error: "" };
}

export function studentRoomReducer(state: StudentRoomState, action: StudentRoomAction): StudentRoomState {
  switch (action.type) {
    case "initialize":
      return { ...state, participantId: action.participantId, nickname: action.nickname, token: action.token, error: "" };
    case "room_state":
      return { ...state, room: action.room, locked: action.room.phase !== "question_open" ? state.locked : false, error: "" };
    case "select_answer":
      return state.room?.phase === "question_open" && !state.locked ? { ...state, selectedAnswer: action.answer } : state;
    case "set_confidence":
      return Number.isInteger(action.confidence) && action.confidence >= 1 && action.confidence <= 10 && !state.locked ? { ...state, confidence: action.confidence } : state;
    case "lock_answer":
      return state.selectedAnswer && state.room?.phase === "question_open" ? { ...state, locked: true } : state;
    case "set_connected":
      return { ...state, connected: action.connected };
    case "error":
      return { ...state, error: action.message };
    default:
      return state;
  }
}

