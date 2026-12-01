import { describe, expect, it } from "vitest";
import { mockQuestions } from "../lib/game/mock-data";
import { createTeacherRoomState, teacherRoomReducer, toPublicRoomState } from "../lib/classroom/room-state";
import { createStudentRoomState, studentRoomReducer } from "../lib/classroom/student-state";

const alice = { id: "alice", nickname: "Alice", token: "🏎️", score: 0, streak: 0, joinedAt: 1, connected: true };

describe("local classroom room state", () => {
  it("accepts students and prevents duplicate nicknames", () => {
    let state = createTeacherRoomState("123456", mockQuestions, 2);
    state = teacherRoomReducer(state, { type: "student_joined", participant: alice });
    state = teacherRoomReducer(state, { type: "student_joined", participant: { ...alice, id: "alice-2" } });
    expect(state.participants).toHaveLength(1);
  });

  it("withholds the answer key before reveal", () => {
    let state = createTeacherRoomState("123456", mockQuestions, 2);
    state = teacherRoomReducer(state, { type: "student_joined", participant: alice });
    state = teacherRoomReducer(state, { type: "start_question" });
    const publicState = toPublicRoomState(state);
    expect(publicState.question).not.toHaveProperty("correctAnswer");
    expect(state.questions[0].correctAnswer).toBeTruthy();
  });

  it("scores locked answers only during the open question", () => {
    let state = createTeacherRoomState("123456", mockQuestions, 2);
    state = teacherRoomReducer(state, { type: "student_joined", participant: alice });
    state = teacherRoomReducer(state, { type: "start_question" });
    state = teacherRoomReducer(state, { type: "submit_answer", submission: { participantId: "alice", answer: mockQuestions[0].correctAnswer, confidence: 10, submittedAt: 2 } });
    state = teacherRoomReducer(state, { type: "close_answers" });
    state = teacherRoomReducer(state, { type: "submit_answer", submission: { participantId: "alice", answer: "late", confidence: 1, submittedAt: 3 } });
    state = teacherRoomReducer(state, { type: "reveal_answer" });
    expect(state.reveal?.pointsByParticipant.alice).toBe(2000);
    expect(state.participants[0].streak).toBe(1);
  });

  it("moves through leaderboard and finishes after the configured rounds", () => {
    let state = createTeacherRoomState("123456", mockQuestions, 1);
    state = teacherRoomReducer(state, { type: "start_question" });
    state = teacherRoomReducer(state, { type: "reveal_answer" });
    state = teacherRoomReducer(state, { type: "show_leaderboard" });
    state = teacherRoomReducer(state, { type: "next_question" });
    expect(state.phase).toBe("finished");
  });
});

describe("student local room state", () => {
  it("locks confidence and cannot change it afterward", () => {
    let state = createStudentRoomState("alice", "Alice", "🏎️");
    let teacherState = createTeacherRoomState("123456", mockQuestions, 1);
    teacherState = teacherRoomReducer(teacherState, { type: "start_question" });
    state = studentRoomReducer(state, { type: "room_state", room: toPublicRoomState(teacherState) });
    state = studentRoomReducer(state, { type: "select_answer", answer: mockQuestions[0].options[0] });
    state = studentRoomReducer(state, { type: "set_confidence", confidence: 10 });
    state = studentRoomReducer(state, { type: "lock_answer" });
    state = studentRoomReducer(state, { type: "set_confidence", confidence: 1 });
    expect(state.locked).toBe(true);
    expect(state.confidence).toBe(10);
  });
});
