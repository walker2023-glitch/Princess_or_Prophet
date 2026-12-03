import { describe, expect, it } from "vitest";
import { localPackFromDatabaseRow, parseQuoteCsv, parseQuotePackJson } from "../lib/data/quote-pack-repository";
import { questionsFromLocalQuotePack } from "../lib/classroom/local-question-adapter";
import { createTeacherRoomState, toPublicRoomState } from "../lib/classroom/room-state";
import type { LocalQuotePack } from "../lib/data/quote-pack-repository";

const pack: LocalQuotePack = {
  id: "pack-1", title: "Test pack", description: "", quoteCount: 1, playableQuestionCount: 1, status: "draft", updatedAt: "2026-01-01T00:00:00.000Z",
  quotes: [{ id: "quote-1", quote: { text: "A reviewed quotation", speakerName: "A Speaker", speakerCategory: "prophet", year: 2020, sourceTitle: "A Talk", sourceType: "general_conference", sourceUrl: "", explanation: "", theme: "", alternativeSpeakers: ["Another Speaker"], alternativeSources: ["Another Source"], alternativeQuotes: ["Another quotation"] }, drafts: [{ id: "speaker", type: "speaker", prompt: "Who said it?", options: ["A Speaker", "Another Speaker"], correctAnswer: "A Speaker", reviewed: true }] }]
};

describe("offline quote-pack contracts", () => {
  it("only adapts reviewed questions for local gameplay", () => {
    const unreviewed = { ...pack, quotes: [{ ...pack.quotes[0], drafts: [...pack.quotes[0].drafts, { ...pack.quotes[0].drafts[0], id: "unreviewed", reviewed: false }] }] };
    expect(questionsFromLocalQuotePack(unreviewed)).toHaveLength(1);
    const room = toPublicRoomState(createTeacherRoomState("123456", questionsFromLocalQuotePack(unreviewed), 1));
    expect(room.question).toBeNull();
    const openRoom = toPublicRoomState({ ...createTeacherRoomState("123456", questionsFromLocalQuotePack(unreviewed), 1), phase: "question_open" });
    expect(openRoom.question?.correctAnswer).toBeUndefined();
  });

  it("validates an exported JSON pack", () => {
    const parsed = parseQuotePackJson(JSON.stringify(pack));
    expect(parsed.title).toBe("Test pack");
    expect(parsed.quotes[0]?.drafts[0]?.reviewed).toBe(true);
  });

  it("rejects incomplete JSON packs", () => {
    expect(() => parseQuotePackJson(JSON.stringify({ title: "Broken" }))).toThrow(/invalid quote|quote pack needs at least one/i);
  });

  it("parses the documented CSV quote format into unreviewed drafts", () => {
    const csv = "text,speakerName,speakerCategory,year,sourceTitle,sourceType,sourceUrl,explanation,theme,alternativeSpeakers,alternativeSources,alternativeQuotes\n\"A reviewed quotation\",A Speaker,prophet,2020,A Talk,general_conference,,,,Another Speaker,Another Source,Another quotation\n\"Another quotation\",B Speaker,princess,2021,A Movie,movie,,,,,,";
    const parsed = parseQuoteCsv(csv);
    expect(parsed.quotes[0]?.quote.speakerName).toBe("A Speaker");
    expect(parsed.quotes).toHaveLength(2);
    expect(parsed.quotes.every((entry) => entry.drafts.every((draft) => !draft.reviewed))).toBe(true);
  });

  it("maps a saved Supabase pack into playable questions without dropping the answer key", () => {
    const loaded = localPackFromDatabaseRow({
      id: "pack-db",
      title: "Saved pack",
      description: "",
      status: "ready",
      updated_at: "2026-12-03T00:00:00.000Z",
      quotes: [{
        id: "quote-db",
        text: "A reviewed quotation",
        speaker_name: "A Speaker",
        speaker_category: "prophet",
        year: 2020,
        source_title: "A Talk",
        source_type: "general_conference",
        source_url: "",
        explanation: "Because it was said then.",
        theme: "",
        question_variations: [{
          id: "speaker",
          question_type: "speaker",
          prompt: "Who said it?",
          answer_options: ["A Speaker", "Another Speaker"],
          correct_answer: "A Speaker",
          enabled: true,
          reviewed: true
        }]
      }]
    });
    expect(questionsFromLocalQuotePack(loaded)[0]?.correctAnswer).toBe("A Speaker");
  });

  it("adapts reviewed questions across multiple quote entries", () => {
    const second = { ...pack.quotes[0], id: "quote-2", quote: { ...pack.quotes[0].quote, speakerName: "Second Speaker" } };
    const multi = { ...pack, quotes: [...pack.quotes, second], playableQuestionCount: 2, quoteCount: 2 };
    expect(questionsFromLocalQuotePack(multi)).toHaveLength(2);
    expect(questionsFromLocalQuotePack(multi)[1]?.speaker).toBe("Second Speaker");
  });
});
