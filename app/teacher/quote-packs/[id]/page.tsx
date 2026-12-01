"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLocalQuotePack, updateLocalQuotePack, type LocalQuotePack } from "../../../../lib/data/quote-pack-repository";

export default function EditQuotePackPage({ params }: { params: Promise<{ id: string }> }) {
  const [pack, setPack] = useState<LocalQuotePack | null>(null);
  const [message, setMessage] = useState("Loading quote pack…");

  useEffect(() => { void params.then(({ id }) => getLocalQuotePack(id).then((value) => { setPack(value); setMessage(value ? "" : "Quote pack was not found in local demo storage."); })); }, [params]);

  function updateDraft(index: number, field: "prompt" | "correctAnswer", value: string) {
    setPack((current) => current ? { ...current, drafts: current.drafts.map((draft, draftIndex) => draftIndex === index ? { ...draft, [field]: value, reviewed: false } : draft) } : current);
  }

  async function save() {
    if (!pack) return;
    try {
      await updateLocalQuotePack(pack.id, { title: pack.title, description: pack.description, quote: pack.quote, drafts: pack.drafts });
      setMessage("Saved. Edited questions must be reviewed again before they are playable.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save quote pack."); }
  }

  if (!pack) return <main style={{ maxWidth: 900, margin: "0 auto", padding: 32 }}><Link href="/teacher">← Teacher dashboard</Link><p>{message}</p></main>;
  return <main style={{ maxWidth: 900, margin: "0 auto", padding: 32, color: "#173b3f" }}>
    <Link href="/teacher">← Teacher dashboard</Link>
    <p>Local demo · teacher review</p><h1>{pack.title}</h1>
    <p>{pack.quote.text}</p><p><strong>{pack.quote.speakerName}</strong> · {pack.quote.sourceTitle} ({pack.quote.year})</p>
    <p>Playable questions: {pack.playableQuestionCount} of {pack.drafts.length}</p>
    {pack.drafts.map((draft, index) => <fieldset key={draft.id} style={{ margin: "18px 0", padding: 16 }}>
      <legend>{draft.type} · {draft.reviewed ? "reviewed" : "needs review"}</legend>
      <label>Prompt<textarea value={draft.prompt} onChange={(event) => updateDraft(index, "prompt", event.target.value)} /></label>
      <label>Correct answer<input value={draft.correctAnswer} onChange={(event) => updateDraft(index, "correctAnswer", event.target.value)} /></label>
      <p>Options: {draft.options.join(" · ")}</p>
      <label><input type="checkbox" checked={draft.reviewed} onChange={(event) => setPack((current) => current ? { ...current, drafts: current.drafts.map((item, itemIndex) => itemIndex === index ? { ...item, reviewed: event.target.checked } : item) } : current)} /> Teacher reviewed</label>
    </fieldset>)}
    <button type="button" onClick={() => void save()}>Save reviewed pack</button><p role="status">{message}</p>
  </main>;
}
