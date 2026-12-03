"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLocalQuotePack, updateLocalQuotePack, type LocalQuotePack } from "../../../../lib/data/quote-pack-repository";

export default function EditQuotePackPage({ params }: { params: Promise<{ id: string }> }) {
  const [pack, setPack] = useState<LocalQuotePack | null>(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState("");
  const [message, setMessage] = useState("Loading quote pack…");

  useEffect(() => { void params.then(({ id }) => getLocalQuotePack(id).then((value) => { setPack(value); setSelectedQuoteId(value?.quotes[0]?.id ?? ""); setMessage(value ? "" : "Quote pack was not found in local demo storage."); })); }, [params]);

  function updateEntry(update: (entry: LocalQuotePack["quotes"][number]) => LocalQuotePack["quotes"][number]) {
    setPack((current) => current ? { ...current, quotes: current.quotes.map((entry) => entry.id === selectedQuoteId ? update(entry) : entry) } : current);
  }

  function updateDraft(index: number, field: "prompt" | "correctAnswer", value: string) {
    updateEntry((entry) => ({ ...entry, drafts: entry.drafts.map((draft, draftIndex) => draftIndex === index ? { ...draft, [field]: value, reviewed: false } : draft) }));
  }

  async function save() {
    if (!pack) return;
    try {
      await updateLocalQuotePack(pack.id, { title: pack.title, description: pack.description, quotes: pack.quotes });
      setMessage("Saved. Edited questions must be reviewed again before they are playable.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save quote pack."); }
  }

  function removeSelectedQuote() {
    if (!pack || pack.quotes.length <= 1 || !window.confirm("Remove this quote from the pack?")) return;
    const remaining = pack.quotes.filter((item) => item.id !== selectedQuoteId);
    setPack({ ...pack, quotes: remaining });
    setSelectedQuoteId(remaining[0]?.id ?? "");
  }

  if (!pack) return <main style={{ maxWidth: 900, margin: "0 auto", padding: 32 }}><Link href="/teacher">← Teacher dashboard</Link><p>{message}</p></main>;
  const entry = pack.quotes.find((item) => item.id === selectedQuoteId) ?? pack.quotes[0];
  return <main style={{ maxWidth: 900, margin: "0 auto", padding: 32, color: "#173b3f" }}>
    <Link href="/teacher">← Teacher dashboard</Link>
    <p>Local demo · teacher review</p><h1>{pack.title}</h1>
    <p>{pack.quotes.length} quote(s) · {pack.playableQuestionCount} playable questions</p>
    <label>Quote in this pack<select value={entry?.id ?? ""} onChange={(event) => setSelectedQuoteId(event.target.value)}>{pack.quotes.map((item) => <option key={item.id} value={item.id}>{item.quote.speakerName} — {item.quote.sourceTitle}</option>)}</select></label>
    <button type="button" disabled={pack.quotes.length <= 1} onClick={removeSelectedQuote}>Remove selected quote</button>
    {entry && <section><p>{entry.quote.text}</p><p><strong>{entry.quote.speakerName}</strong> · {entry.quote.sourceTitle} ({entry.quote.year})</p><p>Playable questions for this quote: {entry.drafts.filter((draft) => draft.reviewed).length} of {entry.drafts.length}</p>
      {entry.drafts.map((draft, index) => <fieldset key={draft.id} style={{ margin: "18px 0", padding: 16 }}>
        <legend>{draft.type} · {draft.reviewed ? "reviewed" : "needs review"}</legend>
        <label>Prompt<textarea value={draft.prompt} onChange={(event) => updateDraft(index, "prompt", event.target.value)} /></label>
        <label>Correct answer<input value={draft.correctAnswer} onChange={(event) => updateDraft(index, "correctAnswer", event.target.value)} /></label>
        <p>Options: {draft.options.join(" · ")}</p>
        <label><input type="checkbox" checked={draft.reviewed} onChange={(event) => updateEntry((item) => ({ ...item, drafts: item.drafts.map((draftItem, draftIndex) => draftIndex === index ? { ...draftItem, reviewed: event.target.checked } : draftItem) }))} /> Teacher reviewed</label>
      </fieldset>)}
    </section>}
    <button type="button" onClick={() => void save()}>Save reviewed pack</button><p role="status">{message}</p>
  </main>;
}
