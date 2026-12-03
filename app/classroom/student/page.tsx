"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { createRoomTransport } from "../../../lib/classroom/create-room-transport";
import { readLocalRoomSnapshot } from "../../../lib/classroom/local-room-transport";
import { readStudentSession, saveStudentSession, type StoredStudent } from "../../../lib/classroom/room-persistence";
import { createStudentRoomState, scoredAnswerResult, studentRoomReducer } from "../../../lib/classroom/student-state";
import { isSupabaseConfigured } from "../../../lib/supabase/client";
import type { RoomMessage, RoomTransport } from "../../../lib/classroom/types";
import styles from "../classroom.module.css";

export default function LocalStudentRoom() {
  const [roomCode, setRoomCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [token, setToken] = useState("🏎️");
  const [joined, setJoined] = useState(false);
  const [state, dispatch] = useReducer(studentRoomReducer, createStudentRoomState("", "", ""));
  const transportRef = useRef<RoomTransport | null>(null);
  const joinTokenRef = useRef("");
  const internetRoom = isSupabaseConfigured();

  useEffect(() => () => transportRef.current?.disconnect(), []);
  useEffect(() => {
    const saved = readStudentSession();
    if (saved) void joinRoom(saved);
    // Rejoin once from the saved browser session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function joinRoom(existing?: StoredStudent) {
    const code = (existing?.roomCode ?? roomCode).trim();
    const name = (existing?.nickname ?? nickname).trim();
    const racer = existing?.token ?? token;
    if (!/^\d{6}$/.test(code) || !name) { dispatch({ type: "error", message: "Enter a six-digit room code and nickname." }); return; }
    const participantId = existing?.participantId ?? (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`);
    const joinToken = existing?.joinToken ?? (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-token`);
    joinTokenRef.current = joinToken;
    const transport = createRoomTransport("student");
    transportRef.current?.disconnect();
    transportRef.current = transport;
    try {
      dispatch({ type: "initialize", participantId, nickname: name, token: racer });
      const recall = existing?.submittedAnswer
        ? { answer: existing.submittedAnswer, confidence: existing.submittedConfidence ?? 5, roundIndex: existing.roundIndex ?? 0 }
        : null;
      transport.subscribe((message: RoomMessage) => {
        if (message.type !== "room_state_updated") return;
        dispatch({ type: "room_state", room: message.state });
        if (recall && recall.roundIndex === message.state.roundIndex) dispatch({ type: "recall_submission", ...recall });
      });
      await transport.connect(code, participantId);
      if (!internetRoom) {
        const snapshot = readLocalRoomSnapshot(code);
        if (!snapshot) throw new Error("No room was found with that code. Create the teacher room in this browser first.");
        dispatch({ type: "room_state", room: snapshot });
        if (recall && recall.roundIndex === snapshot.roundIndex) dispatch({ type: "recall_submission", ...recall });
      }
      dispatch({ type: "set_connected", connected: true });
      transport.send({ type: "room_request", roomCode: code, joinToken, participant: { id: participantId, nickname: name, token: racer } });
      saveStudentSession({ roomCode: code, participantId, nickname: name, token: racer, joinToken });
      setRoomCode(code);
      setNickname(name);
      setToken(racer);
      setJoined(true);
    } catch (error) { dispatch({ type: "error", message: error instanceof Error ? error.message : "Could not join the room." }); transport.disconnect(); }
  }

  function lockAnswer() {
    if (!state.room || !state.selectedAnswer || state.locked) return;
    const answer = state.selectedAnswer;
    const confidence = state.confidence;
    const roundIndex = state.room.roundIndex;
    dispatch({ type: "lock_answer" });
    transportRef.current?.send({ type: "submit_answer", roomCode: state.room.roomCode, participantId: state.participantId, answer, confidence, joinToken: joinTokenRef.current });
    const saved = readStudentSession();
    if (saved) saveStudentSession({ ...saved, submittedAnswer: answer, submittedConfidence: confidence, roundIndex });
  }

  if (!joined) return <main className={styles.page}><div className={styles.shell}><section className={styles.card}><p className={styles.eyebrow}>{internetRoom ? "Student racer" : "Same-browser demo · student racer"}</p><h1>Join the classroom race</h1><p className={styles.muted}>{internetRoom ? "Enter the code from the teacher's screen. No account is required." : "Without Supabase, this only works in another tab of this same browser."}</p><label className={styles.field}>Six-digit room code<input value={roomCode} onChange={(event) => setRoomCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" /></label><label className={styles.field}>Nickname<input value={nickname} onChange={(event) => setNickname(event.target.value)} /></label><label className={styles.field}>Racer token<select value={token} onChange={(event) => setToken(event.target.value)}><option>🏎️</option><option>👑</option><option>⚡</option><option>📜</option><option>⭐</option></select></label><button className={styles.button} type="button" onClick={() => void joinRoom()}>Join room</button>{state.error && <div className={styles.error}>{state.error}</div>}</section></div></main>;

  const room = state.room;
  const question = room?.question;
  const sorted = [...(room?.participants ?? [])].sort((a, b) => b.score - a.score);
  const secondsLeft = room?.questionStartedAt ? Math.max(0, room.settings.timeLimitSeconds - Math.floor((Date.now() - room.questionStartedAt) / 1000)) : room?.settings.timeLimitSeconds;
  return <main className={styles.page}><div className={styles.shell}><header className={styles.header}><div><p className={styles.eyebrow}>{internetRoom ? "Student racer" : "Same-browser demo · student racer"}</p><h1>{state.nickname}</h1><p className={styles.muted}>Room {room?.roomCode} · {room?.phase}</p></div><span className={styles.status}>{state.connected ? "Connected" : "Disconnected"}</span></header>{!room && <section className={styles.card}><h2>Connecting to the room</h2><p className={styles.muted}>Waiting for the teacher to send the room.</p></section>}{room?.phase === "lobby" && <section className={styles.card}><h2>Waiting for the teacher</h2><p className={styles.muted}>You are in the room. The next question will appear when the teacher starts it.</p></section>}{(room?.phase === "question_open" || room?.phase === "answer_lock") && question && <section className={styles.card}><span className={styles.status}>Question {room.roundIndex + 1} of {room.totalRounds}</span><p className={styles.muted} aria-live="polite">Time remaining: {secondsLeft} seconds</p><div className={styles.question}><strong>{question.prompt}</strong><blockquote>“{question.quote}”</blockquote></div><div className={styles.options}>{question.options.map((option) => <button className={styles.option} disabled={room.phase !== "question_open" || state.locked} key={option} type="button" onClick={() => dispatch({ type: "select_answer", answer: option })} style={state.selectedAnswer === option ? { outline: "2px solid #facc15" } : undefined}>{option}</button>)}</div>{room.settings.confidenceEnabled && <label className={styles.field}>Confidence: {state.confidence}/10<input type="range" min="1" max="10" value={state.confidence} disabled={state.locked || room.phase !== "question_open"} onChange={(event) => dispatch({ type: "set_confidence", confidence: Number(event.target.value) })} /></label>}<button className={styles.button} disabled={!state.selectedAnswer || state.locked || room.phase !== "question_open"} onClick={lockAnswer}>{state.locked ? "Answer locked" : "Lock answer"}</button>{room.phase === "answer_lock" && <div className={styles.notice}>The teacher is revealing the answer soon.</div>}</section>}{(room?.phase === "reveal" || room?.phase === "leaderboard" || room?.phase === "finished") && room.reveal && <section className={styles.card}><span className={styles.status}>{room.phase}</span><h2>{scoredAnswerResult(state) === "correct" ? "Correct!" : scoredAnswerResult(state) === "unanswered" ? "No locked answer" : "Good try"}</h2><p className={styles.muted}>Correct answer: {room.reveal.correctAnswer}</p><p>{room.reveal.explanation}</p><div className={styles.notice}>Your points this round: {room.reveal.pointsByParticipant[state.participantId] ?? 0}</div></section>}{(room?.phase === "leaderboard" || room?.phase === "finished") && room.settings.leaderboardVisible && <section className={styles.card}><h2>Leaderboard</h2><div className={styles.leaderboard}>{sorted.map((participant, index) => <div className={styles.leader} key={participant.id}><strong>{index + 1}</strong><span>{participant.token} {participant.nickname}</span><b>{participant.score.toLocaleString()}</b></div>)}</div></section>}{room?.phase === "finished" && <section className={styles.card}><h2>Game complete</h2><p className={styles.muted}>Thanks for racing.</p></section>}</div></main>;
}

