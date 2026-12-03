"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getPlayableQuotePack, listQuotePacks, type QuotePackSummary } from "../../../lib/data/quote-pack-repository";
import { mockQuestions } from "../../../lib/game/mock-data";
import { questionsFromLocalQuotePack } from "../../../lib/classroom/local-question-adapter";
import { createRoomTransport } from "../../../lib/classroom/create-room-transport";
import { clearTeacherRoom, readTeacherRoom, saveTeacherRoom } from "../../../lib/classroom/room-persistence";
import { applyNetworkMessage, createTeacherRoomState, teacherRoomReducer, toPublicRoomState } from "../../../lib/classroom/room-state";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "../../../lib/supabase/client";
import type { RoomMessage, RoomTransport, TeacherRoomState } from "../../../lib/classroom/types";
import styles from "../classroom.module.css";

function createCode(): string { return String(Math.floor(100000 + Math.random() * 900000)); }

export default function LocalTeacherRoom() {
  const [state, setState] = useState<TeacherRoomState | null>(null);
  const stateRef = useRef<TeacherRoomState | null>(null);
  const transportRef = useRef<RoomTransport | null>(null);
  const internetRoom = isSupabaseConfigured();
  const [packs, setPacks] = useState<QuotePackSummary[]>([]);
  const [rounds, setRounds] = useState(3);
  const [selectedPackId, setSelectedPackId] = useState("");
  const [useDemoQuestions, setUseDemoQuestions] = useState(false);
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(30);
  const [confidenceEnabled, setConfidenceEnabled] = useState(true);
  const [catchupPowerupsEnabled, setCatchupPowerupsEnabled] = useState(true);
  const [leaderboardVisible, setLeaderboardVisible] = useState(true);
  const [shuffled, setShuffled] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void listQuotePacks().then(setPacks).catch(() => undefined);
    const saved = readTeacherRoom();
    if (saved) void hostRoom(saved);
    return () => transportRef.current?.disconnect();
  }, []);
  useEffect(() => { const timer = window.setInterval(() => { if (stateRef.current?.phase === "question_open") apply({ type: "tick" }); }, 250); return () => window.clearInterval(timer); }, []);

  function broadcast(next: TeacherRoomState) {
    transportRef.current?.send({ type: "room_state_updated", roomCode: next.roomCode, state: toPublicRoomState(next) });
  }

  function commit(next: TeacherRoomState) {
    stateRef.current = next;
    setState(next);
    saveTeacherRoom(next);
    broadcast(next);
  }

  function apply(action: Parameters<typeof teacherRoomReducer>[1]) {
    const current = stateRef.current;
    if (!current) return;
    commit(teacherRoomReducer(current, action));
  }

  function onNetworkMessage(message: RoomMessage) {
    const current = stateRef.current;
    if (!current) return;
    const next = applyNetworkMessage(current, message);
    if (next !== current) commit(next);
  }

  async function hostRoom(next: TeacherRoomState) {
    if (internetRoom) {
      const client = getSupabaseBrowserClient();
      const user = await client?.auth.getUser();
      if (!user?.data.user) {
        setError("Sign in as the teacher before opening a room that other devices can join.");
        return;
      }
    }
    const transport = createRoomTransport("teacher");
    transport.subscribe(onNetworkMessage);
    transportRef.current?.disconnect();
    transportRef.current = transport;
    stateRef.current = next;
    setState(next);
    saveTeacherRoom(next);
    try {
      await transport.connect(next.roomCode, "teacher");
      broadcast(next);
    } catch (roomError) {
      transport.disconnect();
      transportRef.current = null;
      if (next.phase === "lobby" && next.participants.length === 0) clearTeacherRoom();
      stateRef.current = null;
      setState(null);
      setError(roomError instanceof Error ? roomError.message : "Could not open the room.");
    }
  }

  async function createRoom() {
    setError("");
    const selectedPack = selectedPackId ? await getPlayableQuotePack(selectedPackId) : null;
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
    const questionSet = useDemoQuestions ? mockQuestions : selectedQuestions;
    const next = createTeacherRoomState(roomCode, shuffled ? [...questionSet].sort(() => Math.random() - 0.5) : questionSet, rounds, { timeLimitSeconds, confidenceEnabled, catchupPowerupsEnabled, leaderboardVisible, shuffled });
    try {
      await hostRoom(next);
    } catch (roomError) {
      setError(roomError instanceof Error ? roomError.message : "Could not create the room.");
    }
  }

  function leaveRoom() {
    const current = stateRef.current;
    if (current && current.phase !== "finished") commit(teacherRoomReducer(current, { type: "finish_game" }));
    transportRef.current?.disconnect();
    transportRef.current = null;
    clearTeacherRoom();
    stateRef.current = null;
    setState(null);
  }

  function sendAction(action: Parameters<typeof teacherRoomReducer>[1]) { apply(action); }

  function addSimulatedStudent() {
    const current = stateRef.current;
    if (!current) return;
    const index = current.participants.filter((participant) => participant.id.startsWith("simulated-")).length + 1;
    sendAction({ type: "student_joined", participant: { id: `simulated-${index}`, nickname: `Simulated_${index}`, token: ["⚡", "🚀", "⭐", "📜"][index % 4], score: 0, streak: 0, joinedAt: Date.now(), connected: true } });
  }

  function simulateAnswers() {
    const current = stateRef.current;
    if (!current || current.phase !== "question_open") return;
    const question = current.questions[current.currentQuestionIndex];
    current.participants.filter((participant) => participant.id.startsWith("simulated-")).forEach((participant, index) => {
      const answer = index % 2 === 0 ? question.correctAnswer : question.options[(index + 1) % question.options.length];
      sendAction({ type: "submit_answer", submission: { participantId: participant.id, answer, confidence: 5 + (index % 6), submittedAt: Date.now() } });
    });
  }

  return <main className={styles.page}><div className={styles.shell}>
    <header className={styles.header}><div><p className={styles.eyebrow}>{internetRoom ? "Internet room · teacher control" : "Same-browser demo · teacher control"}</p><h1>Run the classroom race</h1><p className={styles.muted}>{internetRoom ? "Students on other devices open /classroom/student and enter the code from this screen. Sign in before creating the room." : "Without Supabase, this room only reaches other tabs in this browser."}</p></div><Link href="/teacher" className={styles.button + " " + styles.secondary}>Teacher dashboard</Link></header>
    {!state ? <section className={styles.card}><h2>Create a room</h2><p className={styles.muted}>Saved quote packs: {packs.length}. Only reviewed questions can be played.</p><label className={styles.field}>Quote pack<select value={selectedPackId} disabled={useDemoQuestions} onChange={(event) => setSelectedPackId(event.target.value)}><option value="">Choose a saved pack</option>{packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.title} ({pack.playableQuestionCount} playable)</option>)}</select></label><label className={styles.checkbox}><input type="checkbox" checked={useDemoQuestions} onChange={(event) => setUseDemoQuestions(event.target.checked)} /> Use clearly labeled demo questions</label><label className={styles.field}>Rounds<select value={rounds} onChange={(event) => setRounds(Number(event.target.value))}><option value="1">1 round</option><option value="2">2 rounds</option><option value="3">3 rounds</option><option value="4">4 rounds</option><option value="5">5 rounds</option></select></label><label className={styles.field}>Seconds per question<input type="number" min="5" max="120" value={timeLimitSeconds} onChange={(event) => setTimeLimitSeconds(Number(event.target.value))} /></label><label className={styles.checkbox}><input type="checkbox" checked={confidenceEnabled} onChange={(event) => setConfidenceEnabled(event.target.checked)} /> Confidence scoring</label><label className={styles.checkbox}><input type="checkbox" checked={catchupPowerupsEnabled} onChange={(event) => setCatchupPowerupsEnabled(event.target.checked)} /> Catch-up power-ups</label><label className={styles.checkbox}><input type="checkbox" checked={leaderboardVisible} onChange={(event) => setLeaderboardVisible(event.target.checked)} /> Show leaderboard each round</label><label className={styles.checkbox}><input type="checkbox" checked={shuffled} onChange={(event) => setShuffled(event.target.checked)} /> Shuffle questions</label><button className={styles.button} type="button" onClick={() => void createRoom()}>Create room</button>{error && <div className={styles.error}>{error}</div>}</section> : <div className={styles.grid}>
      <section className={styles.card}><span className={styles.status}>{internetRoom ? "Internet room" : "Same-browser demo"} · {state.phase}</span><h2>Join code</h2><div className={styles.roomCode}>{state.roomCode}</div><p className={styles.muted}>{internetRoom ? "Students enter this code at /classroom/student on their own phones." : "Open /classroom/student in other tabs of this browser and enter this code."}</p><button className={styles.button + " " + styles.secondary} type="button" onClick={leaveRoom}>New room</button><h2>Students ({state.participants.length})</h2><div className={styles.players}>{state.participants.length === 0 ? <p className={styles.muted}>Waiting for students…</p> : state.participants.map((participant) => <div className={styles.player} key={participant.id}><span>{participant.token} {participant.nickname}{participant.id.startsWith("simulated-") ? " · SIMULATED" : ""}</span><strong>{participant.score.toLocaleString()}</strong></div>)}</div>{state.phase === "lobby" && <button className={styles.button + " " + styles.secondary} type="button" onClick={addSimulatedStudent}>Add simulated student</button>}</section>
      <section className={styles.card}><h2>Teacher controls</h2><p className={styles.muted}>Round {Math.min(state.roundIndex + 1, state.totalRounds)} of {state.totalRounds} · {state.settings.timeLimitSeconds}s · {state.settings.confidenceEnabled ? "confidence on" : "confidence off"}</p>{state.questions[state.currentQuestionIndex] && <div className={styles.question}><strong>{state.questions[state.currentQuestionIndex].prompt}</strong><blockquote>“{state.questions[state.currentQuestionIndex].quote}”</blockquote><small>Answer key: {state.questions[state.currentQuestionIndex].correctAnswer}</small></div>}<div className={styles.buttonRow}><button className={styles.button} disabled={state.phase !== "lobby" && state.phase !== "leaderboard"} onClick={() => sendAction({ type: "start_question" })}>Start question</button><button className={styles.button + " " + styles.secondary} disabled={state.phase !== "question_open"} onClick={() => sendAction({ type: "close_answers" })}>Close answers</button><button className={styles.button + " " + styles.secondary} disabled={state.phase !== "question_open" || !state.participants.some((participant) => participant.id.startsWith("simulated-"))} onClick={simulateAnswers}>Simulate answers</button><button className={styles.button + " " + styles.gold} disabled={state.phase !== "answer_lock" && state.phase !== "question_open"} onClick={() => sendAction({ type: "reveal_answer" })}>Reveal answer</button><button className={styles.button + " " + styles.secondary} disabled={state.phase !== "reveal"} onClick={() => sendAction({ type: "show_leaderboard" })}>Show leaderboard</button><button className={styles.button} disabled={state.phase !== "leaderboard"} onClick={() => sendAction({ type: "next_question" })}>Next question</button><button className={styles.button + " " + styles.secondary} disabled={state.phase === "finished"} onClick={() => sendAction({ type: "finish_game" })}>End game</button></div>{state.reveal && <div className={styles.notice}>Correct answer: <strong>{state.reveal.correctAnswer}</strong> · {Object.keys(state.reveal.pointsByParticipant).length} answer(s) scored.</div>}</section>
    </div>}
  </div></main>;
}

