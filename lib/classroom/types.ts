import type { MockQuestion } from "../game/types";

export type RoomPhase = "lobby" | "question_open" | "answer_lock" | "reveal" | "leaderboard" | "finished";

export type LocalRoomSettings = {
  timeLimitSeconds: number;
  confidenceEnabled: boolean;
  catchupPowerupsEnabled: boolean;
  leaderboardVisible: boolean;
  shuffled: boolean;
};

export type RoomParticipant = {
  id: string;
  nickname: string;
  token: string;
  score: number;
  streak: number;
  joinedAt: number;
  connected: boolean;
};

export type RoomSubmission = {
  participantId: string;
  answer: string;
  confidence: number;
  submittedAt: number;
};

export type PublicQuestion = Omit<MockQuestion, "correctAnswer"> & { correctAnswer?: never };

export type RoomReveal = {
  correctAnswer: string;
  speaker: string;
  category: string;
  year: number;
  sourceTitle: string;
  explanation: string;
  pointsByParticipant: Record<string, number>;
};

export type TeacherRoomState = {
  roomCode: string;
  phase: RoomPhase;
  roundIndex: number;
  totalRounds: number;
  questions: MockQuestion[];
  currentQuestionIndex: number;
  participants: RoomParticipant[];
  submissions: RoomSubmission[];
  reveal: RoomReveal | null;
  settings: LocalRoomSettings;
  questionStartedAt: number | null;
  joinTokens: Record<string, string>;
};

export type PublicRoomState = {
  roomCode: string;
  phase: RoomPhase;
  roundIndex: number;
  totalRounds: number;
  question: PublicQuestion | null;
  participants: RoomParticipant[];
  reveal: RoomReveal | null;
  settings: LocalRoomSettings;
  questionStartedAt: number | null;
};

export type RoomRole = "teacher" | "student";

export type RoomMessage =
  | { type: "room_request"; roomCode: string; joinToken: string; participant: Omit<RoomParticipant, "score" | "streak" | "joinedAt" | "connected"> }
  | { type: "student_joined"; roomCode: string; participant: RoomParticipant }
  | { type: "student_left"; roomCode: string; participantId: string }
  | { type: "submit_answer"; roomCode: string; participantId: string; answer: string; confidence: number; joinToken: string }
  | { type: "room_state_updated"; roomCode: string; state: PublicRoomState };

export type RoomTransport = {
  connect(roomCode: string, participantId: string): Promise<void>;
  disconnect(): void;
  send(message: RoomMessage): void;
  subscribe(listener: (message: RoomMessage) => void): () => void;
};

