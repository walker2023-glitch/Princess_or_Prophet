import { calculatePoints } from "../domain/scoring";
import type { MockQuestion } from "../game/types";
import type {
  PublicRoomState,
  RoomParticipant,
  RoomSubmission,
  RoomReveal,
  TeacherRoomState,
  LocalRoomSettings
} from "./types";

export type TeacherRoomAction =
  | { type: "student_joined"; participant: RoomParticipant }
  | { type: "student_left"; participantId: string }
  | { type: "start_question" }
  | { type: "tick" }
  | { type: "close_answers" }
  | { type: "submit_answer"; submission: RoomSubmission }
  | { type: "reveal_answer" }
  | { type: "show_leaderboard" }
  | { type: "next_question" }
  | { type: "finish_game" };

const defaultSettings: LocalRoomSettings = { timeLimitSeconds: 30, confidenceEnabled: true, catchupPowerupsEnabled: true, leaderboardVisible: true, shuffled: false };

export function createTeacherRoomState(roomCode: string, questions: MockQuestion[], totalRounds = questions.length, settings: Partial<LocalRoomSettings> = {}): TeacherRoomState {
  return {
    roomCode,
    phase: "lobby",
    roundIndex: 0,
    totalRounds: Math.min(totalRounds, questions.length),
    questions: questions.slice(0, totalRounds),
    currentQuestionIndex: 0,
    participants: [],
    submissions: [],
    reveal: null,
    settings: { ...defaultSettings, ...settings },
    questionStartedAt: null
  };
}

function calculateReveal(state: TeacherRoomState): RoomReveal {
  const question = state.questions[state.currentQuestionIndex];
  const pointsByParticipant: Record<string, number> = {};

  state.submissions.forEach((submission) => {
    pointsByParticipant[submission.participantId] = calculatePoints({
      basePoints: 1000,
      isCorrect: submission.answer === question.correctAnswer,
      confidence: submission.confidence
    }).pointsAwarded;
  });

  return {
    correctAnswer: question.correctAnswer,
    speaker: question.speaker,
    category: question.category,
    year: question.year,
    sourceTitle: question.sourceTitle,
    explanation: question.explanation,
    pointsByParticipant
  };
}

export function teacherRoomReducer(state: TeacherRoomState, action: TeacherRoomAction): TeacherRoomState {
  switch (action.type) {
    case "tick":
      return state.phase === "question_open" && state.questionStartedAt !== null && Date.now() - state.questionStartedAt >= state.settings.timeLimitSeconds * 1000 ? { ...state, phase: "answer_lock" } : state;
    case "student_joined": {
      if (state.participants.some((participant) => participant.id === action.participant.id)) return state;
      if (state.participants.some((participant) => participant.nickname.toLowerCase() === action.participant.nickname.toLowerCase())) return state;
      return { ...state, participants: [...state.participants, action.participant] };
    }
    case "student_left":
      return { ...state, participants: state.participants.map((participant) => participant.id === action.participantId ? { ...participant, connected: false } : participant) };
    case "start_question":
      if (state.phase !== "lobby" && state.phase !== "leaderboard") return state;
      return { ...state, phase: "question_open", submissions: [], reveal: null, questionStartedAt: Date.now() };
    case "close_answers":
      return state.phase === "question_open" ? { ...state, phase: "answer_lock" } : state;
    case "submit_answer":
      if (state.phase !== "question_open" || !state.participants.some((participant) => participant.id === action.submission.participantId)) return state;
      if (state.submissions.some((submission) => submission.participantId === action.submission.participantId)) return state;
      return { ...state, submissions: [...state.submissions, action.submission] };
    case "reveal_answer": {
      if (state.phase !== "answer_lock" && state.phase !== "question_open") return state;
      const reveal = calculateReveal(state);
      const participants = state.participants.map((participant) => {
        const points = reveal.pointsByParticipant[participant.id] ?? 0;
        const correct = state.submissions.find((submission) => submission.participantId === participant.id)?.answer === reveal.correctAnswer;
        return { ...participant, score: participant.score + points, streak: correct ? participant.streak + 1 : 0 };
      });
      return { ...state, phase: "reveal", participants, reveal };
    }
    case "show_leaderboard":
      return state.phase === "reveal" ? { ...state, phase: "leaderboard" } : state;
    case "next_question": {
      const nextIndex = state.currentQuestionIndex + 1;
      if (nextIndex >= state.totalRounds) return { ...state, phase: "finished" };
      return { ...state, phase: "question_open", currentQuestionIndex: nextIndex, roundIndex: state.roundIndex + 1, submissions: [], reveal: null, questionStartedAt: Date.now() };
    }
    case "finish_game":
      return { ...state, phase: "finished" };
    default:
      return state;
  }
}

export function toPublicRoomState(state: TeacherRoomState): PublicRoomState {
  const question = state.questions[state.currentQuestionIndex];
  const { correctAnswer: _correctAnswer, ...safeQuestion } = question;
  return {
    roomCode: state.roomCode,
    phase: state.phase,
    roundIndex: state.roundIndex,
    totalRounds: state.totalRounds,
    question: state.phase === "lobby" || state.phase === "finished" ? null : safeQuestion,
    participants: state.participants,
    reveal: state.phase === "reveal" || state.phase === "leaderboard" || state.phase === "finished" ? state.reveal : null
    ,settings: state.settings,
    questionStartedAt: state.questionStartedAt
  };
}

