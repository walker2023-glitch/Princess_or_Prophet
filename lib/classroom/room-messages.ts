import type { PublicQuestion, PublicRoomState, RoomMessage, RoomParticipant, RoomPhase, RoomRole } from "./types";

const phases = new Set<RoomPhase>(["lobby", "question_open", "answer_lock", "reveal", "leaderboard", "finished"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function safeParticipant(value: unknown): RoomParticipant | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.nickname !== "string" || typeof value.token !== "string") return null;
  return {
    id: value.id,
    nickname: value.nickname,
    token: value.token,
    score: typeof value.score === "number" ? value.score : 0,
    streak: typeof value.streak === "number" ? value.streak : 0,
    joinedAt: typeof value.joinedAt === "number" ? value.joinedAt : 0,
    connected: value.connected !== false
  };
}

export function sanitizePublicState(value: unknown): PublicRoomState | null {
  if (!isRecord(value) || typeof value.roomCode !== "string" || !/^\d{6}$/.test(value.roomCode)) return null;
  if (typeof value.phase !== "string" || !phases.has(value.phase as RoomPhase)) return null;
  const phase = value.phase as RoomPhase;
  const revealed = phase === "reveal" || phase === "leaderboard" || phase === "finished";
  let question: PublicQuestion | null = null;
  if (isRecord(value.question) && typeof value.question.id === "string" && typeof value.question.prompt === "string" && Array.isArray(value.question.options)) {
    const { correctAnswer: _correctAnswer, ...rest } = value.question;
    question = rest as unknown as PublicQuestion;
  }
  const reveal = revealed && isRecord(value.reveal) && typeof value.reveal.correctAnswer === "string" ? value.reveal : null;
  const settings = isRecord(value.settings) ? value.settings : {};
  return {
    roomCode: value.roomCode,
    phase,
    roundIndex: typeof value.roundIndex === "number" ? value.roundIndex : 0,
    totalRounds: typeof value.totalRounds === "number" ? value.totalRounds : 0,
    question: phase === "lobby" || phase === "finished" ? null : question,
    participants: Array.isArray(value.participants) ? value.participants.map(safeParticipant).filter((participant): participant is RoomParticipant => Boolean(participant)) : [],
    reveal: reveal as PublicRoomState["reveal"],
    settings: {
      timeLimitSeconds: typeof settings.timeLimitSeconds === "number" ? settings.timeLimitSeconds : 30,
      confidenceEnabled: settings.confidenceEnabled !== false,
      catchupPowerupsEnabled: settings.catchupPowerupsEnabled !== false,
      leaderboardVisible: settings.leaderboardVisible !== false,
      shuffled: settings.shuffled === true
    },
    questionStartedAt: typeof value.questionStartedAt === "number" ? value.questionStartedAt : null
  };
}

export function parseRoomMessage(value: unknown): RoomMessage | null {
  if (!isRecord(value) || typeof value.type !== "string" || typeof value.roomCode !== "string" || !/^\d{6}$/.test(value.roomCode)) return null;
  if (value.type === "room_request") {
    const participant = isRecord(value.participant) ? value.participant : null;
    if (!participant || typeof participant.id !== "string" || typeof participant.nickname !== "string" || typeof participant.token !== "string") return null;
    if (typeof value.joinToken !== "string" || value.joinToken.length < 8) return null;
    return {
      type: "room_request",
      roomCode: value.roomCode,
      joinToken: value.joinToken,
      participant: { id: participant.id, nickname: participant.nickname, token: participant.token }
    };
  }
  if (value.type === "submit_answer") {
    if (typeof value.participantId !== "string" || typeof value.answer !== "string" || typeof value.joinToken !== "string" || value.joinToken.length < 8) return null;
    if (typeof value.confidence !== "number" || !Number.isInteger(value.confidence) || value.confidence < 1 || value.confidence > 10) return null;
    return { type: "submit_answer", roomCode: value.roomCode, participantId: value.participantId, answer: value.answer, confidence: value.confidence, joinToken: value.joinToken };
  }
  if (value.type === "student_left") {
    if (typeof value.participantId !== "string") return null;
    return { type: "student_left", roomCode: value.roomCode, participantId: value.participantId };
  }
  if (value.type === "room_state_updated") {
    const state = sanitizePublicState(value.state);
    if (!state || state.roomCode !== value.roomCode) return null;
    return { type: "room_state_updated", roomCode: value.roomCode, state };
  }
  return null;
}

export function messageAllowedForRole(message: RoomMessage, role: RoomRole): boolean {
  if (role === "teacher") return message.type === "room_request" || message.type === "submit_answer" || message.type === "student_left";
  return message.type === "room_state_updated";
}
