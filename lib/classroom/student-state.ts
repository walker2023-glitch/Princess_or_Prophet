import type { PublicRoomState } from "./types";

export type StudentRoomState = {
  participantId: string;
  nickname: string;
  token: string;
  room: PublicRoomState | null;
  selectedAnswer: string | null;
  submittedAnswer: string | null;
  submittedConfidence: number | null;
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
  | { type: "recall_submission"; answer: string; confidence: number; roundIndex: number }
  | { type: "set_connected"; connected: boolean }
  | { type: "error"; message: string };

export function scoredAnswerResult(state: StudentRoomState): "correct" | "incorrect" | "unanswered" {
  const correct = state.room?.reveal?.correctAnswer;
  const answer = state.submittedAnswer;
  if (!correct || !answer) return "unanswered";
  return answer === correct ? "correct" : "incorrect";
}

function sameOpenQuestion(previous: PublicRoomState | null, next: PublicRoomState): boolean {
  return Boolean(
    previous &&
    previous.phase === "question_open" &&
    next.phase === "question_open" &&
    previous.roundIndex === next.roundIndex &&
    previous.question?.id === next.question?.id
  );
}

export function createStudentRoomState(participantId: string, nickname: string, token: string): StudentRoomState {
  return {
    participantId,
    nickname,
    token,
    room: null,
    selectedAnswer: null,
    submittedAnswer: null,
    submittedConfidence: null,
    confidence: 5,
    locked: false,
    connected: false,
    error: ""
  };
}

export function studentRoomReducer(state: StudentRoomState, action: StudentRoomAction): StudentRoomState {
  switch (action.type) {
    case "initialize":
      return { ...state, participantId: action.participantId, nickname: action.nickname, token: action.token, error: "" };
    case "room_state": {
      const openingNewQuestion = action.room.phase === "question_open" && !sameOpenQuestion(state.room, action.room);
      if (!openingNewQuestion) return { ...state, room: action.room, error: "" };
      return {
        ...state,
        room: action.room,
        selectedAnswer: null,
        submittedAnswer: null,
        submittedConfidence: null,
        confidence: 5,
        locked: false,
        error: ""
      };
    }
    case "select_answer":
      return state.room?.phase === "question_open" && !state.locked ? { ...state, selectedAnswer: action.answer } : state;
    case "set_confidence":
      return Number.isInteger(action.confidence) && action.confidence >= 1 && action.confidence <= 10 && !state.locked ? { ...state, confidence: action.confidence } : state;
    case "lock_answer":
      return state.selectedAnswer && state.room?.phase === "question_open" && !state.locked
        ? { ...state, locked: true, submittedAnswer: state.selectedAnswer, submittedConfidence: state.confidence }
        : state;
    case "recall_submission":
      if (state.room?.roundIndex !== action.roundIndex) return state;
      return {
        ...state,
        submittedAnswer: action.answer,
        submittedConfidence: action.confidence,
        selectedAnswer: action.answer,
        confidence: action.confidence,
        locked: state.room.phase === "question_open" || state.room.phase === "answer_lock"
      };
    case "set_connected":
      return { ...state, connected: action.connected };
    case "error":
      return { ...state, error: action.message };
    default:
      return state;
  }
}

