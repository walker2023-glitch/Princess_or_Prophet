import { describe, expect, it } from "vitest";
import { parseQuoteCsv, parseQuotePackJson } from "../lib/data/quote-pack-repository";
import { questionsFromLocalQuotePack } from "../lib/classroom/local-question-adapter";
import { createTeacherRoomState, toPublicRoomState } from "../lib/classroom/room-state";
import type { LocalQuotePack } from "../lib/data/quote-pack-repository";

const pack: LocalQuotePack = {
  id: "pack-1", title: "Test pack", description: "", quoteCount: 1, playableQuestionCount: 1, status: "draft", updatedAt: "2026-01-01T00:00:00.000Z",
  quote: { text: "A reviewed quotation", speakerName: "A Speaker", speakerCategory: "prophet", year: 2020, sourceTitle: "A Talk", sourceType: "general_conference", sourceUrl: "", explanation: "", theme: "", alternativeSpeakers: ["Another Speaker"], alternativeSources: ["Another Source"], alternativeQuotes: ["Another quotation"] },
  drafts: [{ id: "speaker", type: "speaker", prompt: "Who said it?", options: ["A Speaker", "Another Speaker"], correctAnswer: "A Speaker", reviewed: true }]
};

describe("offline quote-pack contracts", () => {
  it("only adapts reviewed questions for local gameplay", () => {
    const unreviewed = { ...pack, drafts: [...pack.drafts, { ...pack.drafts[0], id: "unreviewed", reviewed: false }] };
    expect(questionsFromLocalQuotePack(unreviewed)).toHaveLength(1);
    const room = toPublicRoomState(createTeacherRoomState("123456", questionsFromLocalQuotePack(unreviewed), 1));
    expect(room.question).toBeNull();
    const openRoom = toPublicRoomState({ ...createTeacherRoomState("123456", questionsFromLocalQuotePack(unreviewed), 1), phase: "question_open" });
    expect(openRoom.question?.correctAnswer).toBeUndefined();
  });

  it("validates an exported JSON pack", () => {
    const parsed = parseQuotePackJson(JSON.stringify(pack));
    expect(parsed.title).toBe("Test pack");
    expect(parsed.drafts[0]?.reviewed).toBe(true);
  });

  it("rejects incomplete JSON packs", () => {
    expect(() => parseQuotePackJson(JSON.stringify({ title: "Broken" }))).toThrow(/invalid quote|quote pack needs at least one/i);
  });

  it("parses the documented CSV quote format into unreviewed drafts", () => {
    const csv = "text,speakerName,speakerCategory,year,sourceTitle,sourceType,sourceUrl,explanation,theme,alternativeSpeakers,alternativeSources,alternativeQuotes\n\"A reviewed quotation\",A Speaker,prophet,2020,A Talk,general_conference,,,,Another Speaker,Another Source,Another quotation";
    const parsed = parseQuoteCsv(csv);
    expect(parsed.quote.speakerName).toBe("A Speaker");
    expect(parsed.drafts.every((draft) => !draft.reviewed)).toBe(true);
  });
});
