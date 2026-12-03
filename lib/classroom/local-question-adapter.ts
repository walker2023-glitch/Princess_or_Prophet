import type { LocalQuotePack } from "../data/quote-pack-repository";
import type { MockQuestion } from "../game/types";

/** Converts only teacher-reviewed, enabled question drafts into student questions. */
export function questionsFromLocalQuotePack(pack: LocalQuotePack, limit = pack.playableQuestionCount): MockQuestion[] {
  return pack.quotes.flatMap((entry) => entry.drafts
    .filter((draft) => draft.reviewed)
    .map((draft) => ({
      id: `${pack.id}-${entry.id}-${draft.id}`,
      quote: entry.quote.text,
      prompt: draft.prompt,
      options: draft.options,
      correctAnswer: draft.correctAnswer,
      speaker: entry.quote.speakerName,
      category: entry.quote.speakerCategory,
      year: entry.quote.year,
      sourceTitle: entry.quote.sourceTitle,
      sourceType: entry.quote.sourceType,
      explanation: entry.quote.explanation
    }))).slice(0, limit);
}

export function isLocalPackPlayable(pack: LocalQuotePack): boolean {
  return questionsFromLocalQuotePack(pack, 1).length > 0;
}
