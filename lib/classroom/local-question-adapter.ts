import type { LocalQuotePack } from "../data/quote-pack-repository";
import type { MockQuestion } from "../game/types";

/** Converts only teacher-reviewed, enabled question drafts into student questions. */
export function questionsFromLocalQuotePack(pack: LocalQuotePack, limit = pack.drafts.length): MockQuestion[] {
  return pack.drafts
    .filter((draft) => draft.reviewed)
    .slice(0, limit)
    .map((draft) => ({
      id: `${pack.id}-${draft.id}`,
      quote: pack.quote.text,
      prompt: draft.prompt,
      options: draft.options,
      correctAnswer: draft.correctAnswer,
      speaker: pack.quote.speakerName,
      category: pack.quote.speakerCategory,
      year: pack.quote.year,
      sourceTitle: pack.quote.sourceTitle,
      sourceType: pack.quote.sourceType,
      explanation: pack.quote.explanation
    }));
}

export function isLocalPackPlayable(pack: LocalQuotePack): boolean {
  return questionsFromLocalQuotePack(pack, 1).length > 0;
}
