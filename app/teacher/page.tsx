"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createGame, type GameSettings, type GameSummary } from "../../lib/data/game-repository";
import { deleteLocalQuotePack, duplicateLocalQuotePack, exportQuotePackCsv, exportQuotePackCsvTemplate, exportQuotePackJson, getLocalQuotePack, listQuotePacks, parseQuoteCsv, parseQuotePackJson, saveImportedLocalQuotePack, type LocalQuotePack, type QuotePackSummary } from "../../lib/data/quote-pack-repository";
import { isSupabaseConfigured, getSupabaseBrowserClient } from "../../lib/supabase/client";
import styles from "./teacher.module.css";

export default function TeacherDashboard() {
  const [packs, setPacks] = useState<QuotePackSummary[]>([]);
  const [selectedPack, setSelectedPack] = useState("");
  const [game, setGame] = useState<GameSummary | null>(null);
  const [error, setError] = useState("");
  const [pendingImport, setPendingImport] = useState<Pick<LocalQuotePack, "title" | "description" | "quotes"> | null>(null);
  const [settings, setSettings] = useState<GameSettings>({
    questionCount: 10,
    timeLimitSeconds: 15,
    confidenceEnabled: true,
    catchupPowerupsEnabled: true
  });

  useEffect(() => {
    void loadPacks();
  }, []);

  async function loadPacks() {
    try {
      setPacks(await listQuotePacks());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load quote packs.");
    }
  }

  async function startGame() {
    if (!selectedPack) {
      setError("Choose a quote pack first.");
      return;
    }

    const pack = packs.find((item) => item.id === selectedPack);
    if (!pack || pack.playableQuestionCount === 0) {
      setError("This pack needs at least one teacher-reviewed question.");
      return;
    }

    try {
      setError("");
      setGame(await createGame(selectedPack, settings));
    } catch (gameError) {
      setError(gameError instanceof Error ? gameError.message : "Could not create game.");
    }
  }

  async function signOut() {
    const client = getSupabaseBrowserClient();
    if (client) await client.auth.signOut();
    window.location.reload();
  }

  function download(filename: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  }

  async function exportSelected() {
    if (!selectedPack) return;
    const pack = await getLocalQuotePack(selectedPack);
    if (pack) download(`${pack.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`, exportQuotePackJson(pack), "application/json");
  }

  async function exportSelectedCsv() {
    if (!selectedPack) return;
    const pack = await getLocalQuotePack(selectedPack);
    if (pack) download(`${pack.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`, exportQuotePackCsv(pack), "text/csv");
  }

  async function importFile(file: File) {
    try {
      const raw = await file.text();
      const parsed = file.name.toLowerCase().endsWith(".csv") ? parseQuoteCsv(raw) : parseQuotePackJson(raw);
      setPendingImport(parsed);
      setError("Import validated. Review the preview and confirm before saving it.");
    } catch (importError) { setError(importError instanceof Error ? importError.message : "Could not import that file."); }
  }

  async function confirmImport() {
    if (!pendingImport) return;
    await saveImportedLocalQuotePack(pendingImport);
    setPendingImport(null);
    await loadPacks();
    setError("Imported a new draft pack. Review its generated questions before playing.");
  }

  async function duplicateSelected() {
    if (!selectedPack) return;
    try { await duplicateLocalQuotePack(selectedPack); await loadPacks(); } catch (duplicateError) { setError(duplicateError instanceof Error ? duplicateError.message : "Could not duplicate pack."); }
  }

  async function removeSelected() {
    if (!selectedPack || !window.confirm("Delete this local quote pack? This cannot be undone.")) return;
    await deleteLocalQuotePack(selectedPack); setSelectedPack(""); await loadPacks();
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div><p className={styles.kicker}>Teacher control room</p><h1>Prophets or Princesses?</h1><p>Prepare quote packs and launch a classroom game.</p></div>
        <div className={styles.actions}><Link href="/teacher/quote-packs/new">New quote pack</Link><Link href="/classroom/teacher">Local control room</Link><Link href="/play">Student preview</Link><button type="button" onClick={signOut}>Sign out</button></div>
      </header>

      {!isSupabaseConfigured() && <div className={styles.demo}>Demo mode: quote packs are stored in this browser until Supabase is configured.</div>}
      {error && <div className={styles.error}>{error}</div>}

      <section className={styles.grid}>
        <div className={styles.panel}>
          <div className={styles.panelHeading}><div><p className={styles.kicker}>Your library</p><h2>Quote packs</h2></div><button type="button" onClick={() => void loadPacks()}>Refresh</button></div>
          {packs.length === 0 ? <p className={styles.empty}>No quote packs yet. Create your first one.</p> : <div className={styles.packList}>{packs.map((pack) => <button type="button" className={selectedPack === pack.id ? styles.packSelected : styles.pack} key={pack.id} onClick={() => setSelectedPack(pack.id)}><strong>{pack.title}</strong><span>{pack.quoteCount} quote · {pack.playableQuestionCount} playable questions</span><small>{pack.status} · updated {new Date(pack.updatedAt).toLocaleDateString()}</small></button>)}</div>}
          {selectedPack && <div className={styles.actions}><Link href={`/teacher/quote-packs/${selectedPack}`}>Review/edit</Link><button type="button" onClick={() => void duplicateSelected()}>Duplicate</button><button type="button" onClick={() => void exportSelected()}>Export JSON</button><button type="button" onClick={() => void exportSelectedCsv()}>Export CSV</button><button type="button" onClick={() => void removeSelected()}>Delete</button></div>}
          {!isSupabaseConfigured() && <div className={styles.actions}><label className={styles.importButton}>Import JSON/CSV<input type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.currentTarget.value = ""; }} /></label><button type="button" onClick={() => download("quote-pack-template.csv", exportQuotePackCsvTemplate(), "text/csv")}>CSV template</button></div>}
          {pendingImport && <div className={styles.demo}><strong>Import preview: {pendingImport.title}</strong><p>{pendingImport.quotes.length} quote(s) · {pendingImport.quotes.reduce((count, entry) => count + entry.drafts.length, 0)} draft questions</p><p>{pendingImport.quotes.slice(0, 3).map((entry) => entry.quote.speakerName).join(" · ")}</p><div className={styles.actions}><button type="button" onClick={() => void confirmImport()}>Save imported draft</button><button type="button" onClick={() => setPendingImport(null)}>Cancel</button></div></div>}
        </div>

        <div className={styles.panel}>
          <p className={styles.kicker}>Game setup</p>
          <h2>Launch a room</h2>
          <label>Questions<input type="number" min="1" max="50" value={settings.questionCount} onChange={(event) => setSettings({ ...settings, questionCount: Number(event.target.value) })} /></label>
          <label>Seconds per question<input type="number" min="5" max="120" value={settings.timeLimitSeconds} onChange={(event) => setSettings({ ...settings, timeLimitSeconds: Number(event.target.value) })} /></label>
          <label className={styles.checkbox}><input type="checkbox" checked={settings.confidenceEnabled} onChange={(event) => setSettings({ ...settings, confidenceEnabled: event.target.checked })} /> Confidence scoring</label>
          <label className={styles.checkbox}><input type="checkbox" checked={settings.catchupPowerupsEnabled} onChange={(event) => setSettings({ ...settings, catchupPowerupsEnabled: event.target.checked })} /> Catch-up power-ups</label>
          <button className={styles.launch} type="button" onClick={() => void startGame()}>Create game room</button>
          {game && <div className={styles.room}><span>Room PIN</span><strong>{game.joinCode}</strong><small>Game created in lobby mode. Realtime joining comes in the next feature.</small></div>}
        </div>
      </section>
    </main>
  );
}
