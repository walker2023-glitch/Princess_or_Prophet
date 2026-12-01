"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getLocalQuotePack, listQuotePacks, type QuotePackSummary } from "../../../lib/data/quote-pack-repository";
import { mockQuestions } from "../../../lib/game/mock-data";
import { questionsFromLocalQuotePack } from "../../../lib/classroom/local-question-adapter";
import { LocalRoomTransport } from "../../../lib/classroom/local-room-transport";
import { createTeacherRoomState, teacherRoomReducer, toPublicRoomState } from "../../../lib/classroom/room-state";
import type { RoomMessage, TeacherRoomState } from "../../../lib/classroom/types";
import styles from "../classroom.module.css";

function createCode(): string { return String(Math.floor(100000 + Math.random() * 900000)); }

export default function LocalTeacherRoom() {
  const [state, setState] = useState<TeacherRoomState | null>(null);
  const stateRef = useRef<TeacherRoomState | null>(null);
  const transportRef = useRef<LocalRoomTransport | null>(null);
  const [packs, setPacks] = useState<QuotePackSummary[]>([]);
  const [rounds, setRounds] = useState(3);
  const [selectedPackId, setSelectedPackId] = useState("");
  const [useDemoQuestions, setUseDemoQuestions] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { void listQuotePacks().then(setPacks).catch(() => undefined); return () => transportRef.current?.disconnect(); }, []);

  function broadcast(next: TeacherRoomState) {
    transportRef.current?.send({ type: "room_state_updated", roomCode: next.roomCode, state: toPublicRoomState(next) });
  }

  function apply(action: Parameters<typeof teacherRoomReducer>[1]) {
    const current = stateRef.current;
    if (!current) return;
    const next = teacherRoomReducer(current, action);
    stateRef.current = next;
    setState(next);
    broadcast(next);
  }

  async function createRoom() {
    setError("");
    const selectedPack = selectedPackId ? await getLocalQuotePack(selectedPackId) : null;
    const selectedQuestions = selectedPack ? questionsFromLocalQuotePack(selectedPack, rounds) : [];
    if (!useDemoQuestions && !selectedPack) {
      setError("Choose a saved quote pack or explicitly select demo questions.");
      return;
    }
    if (!useDemoQuestions && selectedQuestions.length < rounds) {
      setError(`This pack has only ${selectedQuestions.length} reviewed question(s), but ${rounds} round(s) are selected.`);
      return;
    }
    const roomCode = createCode();
    const next = createTeacherRoomState(roomCode, useDemoQuestions ? mockQuestions : selectedQuestions, rounds);
    const transport = new LocalRoomTransport();
    transportRef.current = transport;
    stateRef.current = next;
    setState(next);
    try {
      await transport.connect(roomCode, "teacher");
      transport.subscribe((message: RoomMessage) => {
        if (message.type === "room_request" && message.participant.nickname) {
          apply({ type: "student_joined", participant: { ...message.participant, score: 0, streak: 0, joinedAt: Date.now(), connected: true } });
        }
        if (message.type === "submit_answer") {
          apply({ type: "submit_answer", submission: { participantId: message.participantId, answer: message.answer, confidence: message.confidence, submittedAt: Date.now() } });
        }
      });
      broadcast(next);
    } catch (roomError) {
      setError(roomError instanceof Error ? roomError.message : "Could not create local room.");
    }
  }

  function sendAction(action: Parameters<typeof teacherRoomReducer>[1]) { apply(action); }

  return <main className={styles.page}><div className={styles.shell}>
    <header className={styles.header}><div><p className={styles.eyebrow}>Local demo · teacher control room</p><h1>Run the classroom race</h1><p className={styles.muted}>This simulation works between tabs on the same browser origin. It is not secure internet multiplayer.</p></div><Link href="/teacher" className={styles.button + " " + styles.secondary}>Teacher dashboard</Link></header>
    {!state ? <section className={styles.card}><h2>Create a local room</h2><p className={styles.muted}>Saved quote packs: {packs.length}. Only reviewed questions can be played.</p><label className={styles.field}>Quote pack<select value={selectedPackId} disabled={useDemoQuestions} onChange={(event) => setSelectedPackId(event.target.value)}><option value="">Choose a saved pack</option>{packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.title} ({pack.playableQuestionCount} playable)</option>)}</select></label><label className={styles.checkbox}><input type="checkbox" checked={useDemoQuestions} onChange={(event) => setUseDemoQuestions(event.target.checked)} /> Use clearly labeled demo questions</label><label className={styles.field}>Rounds<select value={rounds} onChange={(event) => setRounds(Number(event.target.value))}><option value="1">1 round</option><option value="2">2 rounds</option><option value="3">3 rounds</option><option value="4">4 rounds</option><option value="5">5 rounds</option></select></label><button className={styles.button} type="button" onClick={() => void createRoom()}>Create local room</button>{error && <div className={styles.error}>{error}</div>}</section> : <div className={styles.grid}>
      <section className={styles.card}><span className={styles.status}>Local demo · {state.phase}</span><h2>Join code</h2><div className={styles.roomCode}>{state.roomCode}</div><p className={styles.muted}>Open <code>/classroom/student</code> in other tabs and enter this code.</p><h2>Students ({state.participants.length})</h2><div className={styles.players}>{state.participants.length === 0 ? <p className={styles.muted}>Waiting for students…</p> : state.participants.map((participant) => <div className={styles.player} key={participant.id}><span>{participant.token} {participant.nickname}</span><strong>{participant.score.toLocaleString()}</strong></div>)}</div></section>
      <section className={styles.card}><h2>Teacher controls</h2><p className={styles.muted}>Round {Math.min(state.roundIndex + 1, state.totalRounds)} of {state.totalRounds}</p>{state.questions[state.currentQuestionIndex] && <div className={styles.question}><strong>{state.questions[state.currentQuestionIndex].prompt}</strong><blockquote>“{state.questions[state.currentQuestionIndex].quote}”</blockquote><small>Answer key: {state.questions[state.currentQuestionIndex].correctAnswer}</small></div>}<div className={styles.buttonRow}><button className={styles.button} disabled={state.phase !== "lobby" && state.phase !== "leaderboard"} onClick={() => sendAction({ type: "start_question" })}>Start question</button><button className={styles.button + " " + styles.secondary} disabled={state.phase !== "question_open"} onClick={() => sendAction({ type: "close_answers" })}>Close answers</button><button className={styles.button + " " + styles.gold} disabled={state.phase !== "answer_lock" && state.phase !== "question_open"} onClick={() => sendAction({ type: "reveal_answer" })}>Reveal answer</button><button className={styles.button + " " + styles.secondary} disabled={state.phase !== "reveal"} onClick={() => sendAction({ type: "show_leaderboard" })}>Show leaderboard</button><button className={styles.button} disabled={state.phase !== "leaderboard"} onClick={() => sendAction({ type: "next_question" })}>Next question</button><button className={styles.button + " " + styles.secondary} disabled={state.phase === "finished"} onClick={() => sendAction({ type: "finish_game" })}>End game</button></div>{state.reveal && <div className={styles.notice}>Correct answer: <strong>{state.reveal.correctAnswer}</strong> · {Object.keys(state.reveal.pointsByParticipant).length} answer(s) scored.</div>}</section>
    </div>}
  </div></main>;
}

