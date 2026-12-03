"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { generateQuestionDrafts, type QuestionDraft } from "../../../../lib/domain/question-generation";
import { defaultQuote, quoteSchema, type Quote, type SpeakerCategory, type SourceType } from "../../../../lib/domain/quote-schema";
import { saveQuotePack, type LocalQuoteEntry } from "../../../../lib/data/quote-pack-repository";

export default function NewQuotePackPage() {
  const router = useRouter();
  const [title, setTitle] = useState("My classroom quote pack");
  const [description, setDescription] = useState("");
  const [quote, setQuote] = useState<Quote>(defaultQuote);
  const [drafts, setDrafts] = useState<QuestionDraft[]>([]);
  const [additionalQuotes, setAdditionalQuotes] = useState<LocalQuoteEntry[]>([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  function updateField<K extends keyof Quote>(field: K, value: Quote[K]) {
    setQuote((current) => ({ ...current, [field]: value }));
  }

  function generate(event: FormEvent) {
    event.preventDefault();
    const result = quoteSchema.safeParse(quote);
    if (!result.success) {
      setMessage(result.error.issues[0]?.message ?? "Check the quote.");
      return;
    }
    setDrafts(generateQuestionDrafts(result.data));
    setMessage("Review the generated questions before saving.");
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    const allQuotes = drafts.length > 0 ? [...additionalQuotes, { id: `quote-${additionalQuotes.length + 1}`, quote, drafts }] : additionalQuotes;
    if (allQuotes.length === 0) {
      setMessage("Generate and review the questions first.");
      return;
    }
    if (allQuotes.some((entry) => entry.drafts.some((draft) => !draft.reviewed))) {
      setMessage("Mark every generated question as teacher reviewed first.");
      return;
    }

    try {
      setSaving(true);
      setMessage("Saving quote pack…");
      await saveQuotePack({ title, description, quote: allQuotes[0].quote, drafts: allQuotes[0].drafts, quotes: allQuotes });
      router.push("/teacher");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save quote pack.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: 32, color: "#173b3f" }}>
      <p>Teacher quote authoring</p>
      <h1>Create a quote pack</h1>
      <form onSubmit={generate}>
        <label>Pack title<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
        <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label>Quote<textarea rows={5} value={quote.text} onChange={(event) => updateField("text", event.target.value)} required /></label>
        <label>Speaker<input value={quote.speakerName} onChange={(event) => updateField("speakerName", event.target.value)} required /></label>
        <label>Category<select value={quote.speakerCategory} onChange={(event) => updateField("speakerCategory", event.target.value as SpeakerCategory)}><option value="prophet">Prophet</option><option value="princess">Princess</option><option value="other_real_person">Other real person</option><option value="other_fictional_character">Other fictional character</option></select></label>
        <label>Year<input type="number" value={quote.year} onChange={(event) => updateField("year", Number(event.target.value))} required /></label>
        <label>Source title<input value={quote.sourceTitle} onChange={(event) => updateField("sourceTitle", event.target.value)} required /></label>
        <label>Source type<select value={quote.sourceType} onChange={(event) => updateField("sourceType", event.target.value as SourceType)}><option value="general_conference">General conference</option><option value="church_talk">Church talk</option><option value="scripture">Scripture</option><option value="movie">Movie</option><option value="book">Book</option><option value="interview">Interview</option><option value="other">Other</option></select></label>
        <label>Source URL<input type="url" value={quote.sourceUrl} onChange={(event) => updateField("sourceUrl", event.target.value)} /></label>
        <label>Explanation<textarea value={quote.explanation} onChange={(event) => updateField("explanation", event.target.value)} /></label>
        <button type="submit">Generate questions</button>
      </form>

      {message && <p>{message}</p>}

      {drafts.length > 0 && (
        <form onSubmit={save}>
          <h2>Review before saving</h2>
          {additionalQuotes.length > 0 && <p>{additionalQuotes.length} additional quote(s) already added to this pack.</p>}
          {drafts.map((draft, index) => (
            <fieldset key={draft.id} style={{ margin: "16px 0", padding: 16 }}>
              <legend>{draft.type}</legend>
              <p>{draft.prompt}</p>
              {draft.options.map((option, optionIndex) => <input key={optionIndex} value={option} aria-label={"Option " + (optionIndex + 1)} onChange={(event) => setDrafts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, options: item.options.map((itemOption, itemOptionIndex) => itemOptionIndex === optionIndex ? event.target.value : itemOption), reviewed: false } : item))} />)}
              <label>Correct answer<input value={draft.correctAnswer} onChange={(event) => setDrafts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, correctAnswer: event.target.value, reviewed: false } : item))} /></label>
              <label><input type="checkbox" checked={draft.reviewed} onChange={(event) => setDrafts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, reviewed: event.target.checked } : item))} /> Teacher reviewed</label>
            </fieldset>
          ))}
          <button type="button" onClick={() => { if (drafts.some((draft) => !draft.reviewed)) { setMessage("Review every question before adding another quote."); return; } setAdditionalQuotes((current) => [...current, { id: `quote-${current.length + 1}`, quote, drafts }]); setQuote(defaultQuote); setDrafts([]); setMessage("Quote added. Enter the next quote or save this pack."); }}>Add another quote</button>
          <button type="button" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save quote pack"}</button>
          <p role="status" aria-live="polite">{message}</p>
        </form>
      )}
      {drafts.length === 0 && additionalQuotes.length > 0 && <section><h2>Pack ready to save</h2><p>{additionalQuotes.length} reviewed quote(s) are ready.</p><button type="button" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save quote pack"}</button><p role="status" aria-live="polite">{message}</p></section>}
    </main>
  );
}
