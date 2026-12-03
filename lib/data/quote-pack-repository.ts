import type { QuestionDraft } from "../domain/question-generation";
import type { Quote } from "../domain/quote-schema";
import { quoteSchema } from "../domain/quote-schema";
import { getSupabaseBrowserClient } from "../supabase/client";

export type QuotePackSummary = {
  id: string;
  title: string;
  description: string;
  status: "draft" | "ready" | "archived";
  quoteCount: number;
  playableQuestionCount: number;
  updatedAt: string;
};

export type QuotePackInput = {
  title: string;
  description: string;
  quote: Quote;
  drafts: QuestionDraft[];
  quotes?: LocalQuoteEntry[];
};

export type LocalQuotePack = QuotePackSummary & {
  quotes: LocalQuoteEntry[];
};

export type LocalQuoteEntry = {
  id: string;
  quote: Quote;
  drafts: QuestionDraft[];
};

export type LocalQuotePackInput = {
  title: string;
  description: string;
  quotes: LocalQuoteEntry[];
};

const LOCAL_KEY = "prophets-or-princesses.quote-packs";
const LOCAL_RECORDS_KEY = "prophets-or-princesses.quote-pack-records";

type SupabaseQuotePackRow = {
  id: string;
  title: string;
  description: string;
  status: "draft" | "ready" | "archived";
  updated_at: string;
  quotes?: Array<{
    question_variations?: Array<{
      reviewed: boolean;
      enabled: boolean;
    }> | null;
  }> | null;
};

function readableDatabaseError(error: unknown, fallback: string): Error {
  if (error instanceof Error && error.message) return error;
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const parts = [value.message, value.details, value.hint].filter((part): part is string => typeof part === "string" && part.length > 0);
    if (parts.length > 0) return new Error(`${parts[0]}${parts[1] ? ` (${parts[1]})` : ""}`);
    if (typeof value.code === "string") return new Error(`${fallback} (Supabase error ${value.code})`);
  }
  return new Error(fallback);
}

function readLocal(): QuotePackSummary[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(LOCAL_KEY);
  return raw ? (JSON.parse(raw) as QuotePackSummary[]) : [];
}

function readLocalRecords(): LocalQuotePack[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(LOCAL_RECORDS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Array<LocalQuotePack & { quote?: Quote; drafts?: QuestionDraft[] }>;
    return parsed.map((pack) => {
      if (Array.isArray(pack.quotes)) return pack;
      if (pack.quote && pack.drafts) {
        return { ...pack, quotes: [{ id: `${pack.id}-quote-1`, quote: pack.quote, drafts: pack.drafts }] };
      }
      return { ...pack, quotes: [] };
    });
  } catch {
    return [];
  }
}

function writeLocalRecords(packs: LocalQuotePack[]) {
  window.localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(packs));
}

function summaryFor(input: { id: string; title: string; description: string; quotes: LocalQuoteEntry[]; updatedAt: string }): LocalQuotePack {
  const playableQuestionCount = input.quotes.reduce((count, entry) => count + entry.drafts.filter((draft) => draft.reviewed).length, 0);
  return {
    id: input.id,
    title: input.title,
    description: input.description,
    status: playableQuestionCount > 0 && input.quotes.every((entry) => entry.drafts.length > 0 && entry.drafts.every((draft) => draft.reviewed)) ? "ready" : "draft",
    quoteCount: input.quotes.length,
    playableQuestionCount,
    updatedAt: input.updatedAt,
    quotes: input.quotes
  };
}

function writeLocal(packs: QuotePackSummary[]) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(packs));
}

export async function listQuotePacks(): Promise<QuotePackSummary[]> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return readLocalRecords().map(({ quotes, ...summary }) => summary);
  }

  const { data, error } = await (client as any)
    .from("quote_packs")
    .select("id,title,description,status,updated_at,quotes(id,question_variations(id,reviewed,enabled))")
    .order("updated_at", { ascending: false });

  if (error) throw error;

  const packs = (data ?? []) as SupabaseQuotePackRow[];
  return packs.map((pack) => {
    const quotes = pack.quotes ?? [];
    const playableQuestionCount = quotes.reduce(
      (total, quote) =>
        total + (quote.question_variations ?? []).filter((variation) => variation.reviewed && variation.enabled).length,
      0
    );

    return {
      id: pack.id,
      title: pack.title,
      description: pack.description,
      status: pack.status,
      quoteCount: quotes.length,
      playableQuestionCount,
      updatedAt: pack.updated_at
    };
  });
}

export async function saveQuotePack(input: QuotePackInput): Promise<QuotePackSummary> {
  const client = getSupabaseBrowserClient();
  const entries = input.quotes ?? [{ id: "quote-1", quote: input.quote, drafts: input.drafts }];
  const isReady = entries.length > 0 && entries.every((entry) => entry.drafts.length > 0 && entry.drafts.every((draft) => draft.reviewed));

  if (!client) {
    const now = new Date().toISOString();
    const pack = summaryFor({
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()),
      title: input.title,
      description: input.description,
      quotes: entries,
      updatedAt: now
    });
    const records = readLocalRecords();
    writeLocalRecords([pack, ...records.filter((item) => item.id !== pack.id)]);
    writeLocal(readLocalRecords().map(({ quotes, ...summary }) => summary));
    return pack;
  }

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError) throw readableDatabaseError(userError, "Could not check the teacher session.");
  if (!userData.user) throw new Error("Sign in as a teacher before saving quote packs.");

  const { data: pack, error: packError } = await (client as any)
    .from("quote_packs")
    .insert({ owner_id: userData.user.id, title: input.title, description: input.description, status: isReady ? "ready" : "draft" })
    .select("id,title,description,status,updated_at")
    .single();

  if (packError || !pack) throw readableDatabaseError(packError, "Could not create quote pack.");

  for (const entry of entries) {
    const { data: savedQuote, error: quoteError } = await client
      .from("quotes")
      .insert({
        quote_pack_id: pack.id,
        text: entry.quote.text,
        speaker_name: entry.quote.speakerName,
        speaker_category: entry.quote.speakerCategory,
        year: entry.quote.year,
        source_title: entry.quote.sourceTitle,
        source_type: entry.quote.sourceType,
        source_url: entry.quote.sourceUrl,
        explanation: entry.quote.explanation,
        theme: entry.quote.theme,
        verification_status: entry.drafts.every((draft) => draft.reviewed) ? "teacher_verified" : "draft",
        copyright_notes: ""
      })
      .select("id")
      .single();

    if (quoteError || !savedQuote) throw readableDatabaseError(quoteError, "Could not save quote.");

    const { error: variationError } = await client.from("question_variations").insert(
      entry.drafts.map((draft) => ({
        quote_id: savedQuote.id,
        question_type: draft.type,
        prompt: draft.prompt,
        answer_options: draft.options,
        correct_answer: draft.correctAnswer,
        enabled: true,
        reviewed: draft.reviewed
      }))
    );

    if (variationError) throw readableDatabaseError(variationError, "Could not save question variations.");
  }

  return {
    id: pack.id,
    title: pack.title,
    description: pack.description,
    status: isReady ? "ready" : "draft",
    quoteCount: entries.length,
    playableQuestionCount: entries.reduce((total, entry) => total + entry.drafts.filter((draft) => draft.reviewed).length, 0),
    updatedAt: pack.updated_at
  };
}

export async function getLocalQuotePack(id: string): Promise<LocalQuotePack | null> {
  if (getSupabaseBrowserClient()) return null;
  return readLocalRecords().find((pack) => pack.id === id) ?? null;
}

type DatabasePackRow = {
  id: string;
  title: string;
  description: string;
  status: "draft" | "ready" | "archived";
  updated_at: string;
  quotes: Array<{
    id: string;
    text: string;
    speaker_name: string;
    speaker_category: Quote["speakerCategory"];
    year: number;
    source_title: string;
    source_type: Quote["sourceType"];
    source_url: string;
    explanation: string;
    theme: string;
    question_variations: Array<{
      id: string;
      question_type: QuestionDraft["type"];
      prompt: string;
      answer_options: string[] | null;
      correct_answer: string;
      enabled: boolean;
      reviewed: boolean;
    }> | null;
  }> | null;
};

export function localPackFromDatabaseRow(row: DatabasePackRow): LocalQuotePack {
  const quotes: LocalQuoteEntry[] = (row.quotes ?? []).map((quote) => ({
    id: quote.id,
    quote: {
      text: quote.text,
      speakerName: quote.speaker_name,
      speakerCategory: quote.speaker_category,
      year: quote.year,
      sourceTitle: quote.source_title,
      sourceType: quote.source_type,
      sourceUrl: quote.source_url ?? "",
      explanation: quote.explanation ?? "",
      theme: quote.theme ?? "",
      alternativeSpeakers: [],
      alternativeSources: [],
      alternativeQuotes: []
    },
    drafts: (quote.question_variations ?? []).filter((variation) => variation.enabled !== false).map((variation) => ({
      id: variation.id,
      type: variation.question_type,
      prompt: variation.prompt,
      options: Array.isArray(variation.answer_options) ? variation.answer_options : [],
      correctAnswer: variation.correct_answer,
      reviewed: Boolean(variation.reviewed)
    }))
  }));
  return summaryFor({ id: row.id, title: row.title, description: row.description ?? "", quotes, updatedAt: row.updated_at });
}

export async function getPlayableQuotePack(id: string): Promise<LocalQuotePack | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return readLocalRecords().find((pack) => pack.id === id) ?? null;
  const { data, error } = await (client as any)
    .from("quote_packs")
    .select("id,title,description,status,updated_at,quotes(id,text,speaker_name,speaker_category,year,source_title,source_type,source_url,explanation,theme,question_variations(id,question_type,prompt,answer_options,correct_answer,enabled,reviewed))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message || "Could not load that quote pack.");
  return data ? localPackFromDatabaseRow(data as DatabasePackRow) : null;
}

export async function updateLocalQuotePack(id: string, input: LocalQuotePackInput): Promise<QuotePackSummary> {
  if (getSupabaseBrowserClient()) throw new Error("Editing local quote packs is only available in demo mode.");
  const current = await getLocalQuotePack(id);
  if (!current) throw new Error("Quote pack was not found.");
  const updated = summaryFor({ id, title: input.title, description: input.description, quotes: input.quotes, updatedAt: new Date().toISOString() });
  const records = readLocalRecords().map((pack) => (pack.id === id ? updated : pack));
  writeLocalRecords(records);
  writeLocal(records.map(({ quotes, ...summary }) => summary));
  return updated;
}

export async function duplicateLocalQuotePack(id: string): Promise<QuotePackSummary> {
  if (getSupabaseBrowserClient()) throw new Error("Duplicating local quote packs is only available in demo mode.");
  const current = await getLocalQuotePack(id);
  if (!current) throw new Error("Quote pack was not found.");
  const copy = summaryFor({
    ...current,
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()),
    title: `${current.title} (Copy)`,
    updatedAt: new Date().toISOString(),
    quotes: current.quotes.map((entry) => ({ ...entry, id: `${entry.id}-copy`, drafts: entry.drafts.map((draft) => ({ ...draft })) }))
  });
  const records = readLocalRecords();
  writeLocalRecords([copy, ...records]);
  writeLocal([copy, ...records].map(({ quotes, ...summary }) => summary));
  return copy;
}

export async function deleteLocalQuotePack(id: string): Promise<void> {
  if (getSupabaseBrowserClient()) throw new Error("Deleting local quote packs is only available in demo mode.");
  const records = readLocalRecords().filter((pack) => pack.id !== id);
  writeLocalRecords(records);
  writeLocal(records.map(({ quotes, ...summary }) => summary));
}

export async function saveImportedLocalQuotePack(pack: LocalQuotePackInput): Promise<QuotePackSummary> {
  const client = getSupabaseBrowserClient();
  if (client) throw new Error("Importing local quote packs is only available in demo mode.");
  const record = summaryFor({ ...pack, id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()), updatedAt: new Date().toISOString() });
  const records = readLocalRecords();
  writeLocalRecords([record, ...records]);
  writeLocal([record, ...records].map(({ quotes, ...summary }) => summary));
  return record;
}

export function exportQuotePackJson(pack: LocalQuotePack): string {
  return JSON.stringify({ format: "prophets-or-princesses.quote-pack", version: 1, ...pack }, null, 2);
}

export function exportQuotePackCsvTemplate(): string {
  return "text,speakerName,speakerCategory,year,sourceTitle,sourceType,sourceUrl,explanation,theme,alternativeSpeakers,alternativeSources,alternativeQuotes\n";
}

function csvEscape(value: string | number): string {
  const text = String(value);
  return /[,"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportQuotePackCsv(pack: LocalQuotePack): string {
  const header = exportQuotePackCsvTemplate().trimEnd();
  const rows = pack.quotes.map((entry) => [entry.quote.text, entry.quote.speakerName, entry.quote.speakerCategory, entry.quote.year, entry.quote.sourceTitle, entry.quote.sourceType, entry.quote.sourceUrl, entry.quote.explanation, entry.quote.theme, entry.quote.alternativeSpeakers.join("|"), entry.quote.alternativeSources.join("|"), entry.quote.alternativeQuotes.join("|")].map(csvEscape).join(","));
  return [header, ...rows].join("\n") + "\n";
}

export function parseQuotePackJson(raw: string): LocalQuotePackInput {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object") throw new Error("The file must contain a quote-pack object.");
  const record = value as Record<string, unknown>;
  const legacyQuoteResult = quoteSchema.safeParse(record.quote);
  if (typeof record.title !== "string" || !record.title.trim()) throw new Error("The quote pack needs a title.");
  const entries = Array.isArray(record.quotes) ? record.quotes as LocalQuoteEntry[] : legacyQuoteResult.success && Array.isArray(record.drafts) ? [{ id: "quote-1", quote: legacyQuoteResult.data, drafts: record.drafts as QuestionDraft[] }] : [];
  if (entries.length === 0) throw new Error("The quote pack needs at least one valid quote.");
  for (const entry of entries) {
    const quoteResult = quoteSchema.safeParse(entry.quote);
    if (!quoteResult.success || !entry.id || !Array.isArray(entry.drafts) || entry.drafts.some((draft) => !draft.id || !draft.prompt || !Array.isArray(draft.options) || !draft.correctAnswer)) throw new Error("Every quote needs valid question variations.");
  }
  return { title: record.title, description: typeof record.description === "string" ? record.description : "", quotes: entries };
}

function csvFields(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && line[index + 1] === '"') { field += '"'; index += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === "," && !quoted) { fields.push(field); field = ""; continue; }
    field += char;
  }
  fields.push(field);
  return fields;
}

export function parseQuoteCsv(raw: string): LocalQuotePackInput {
  const lines = raw.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV must include a header and at least one quote row.");
  const headers = csvFields(lines[0]);
  const entries: LocalQuoteEntry[] = lines.slice(1).map((line, lineIndex) => {
  const values = csvFields(line);
  const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  const quoteResult = quoteSchema.safeParse({
    text: row.text,
    speakerName: row.speakerName,
    speakerCategory: row.speakerCategory,
    year: Number(row.year),
    sourceTitle: row.sourceTitle,
    sourceType: row.sourceType,
    sourceUrl: row.sourceUrl ?? "",
    explanation: row.explanation ?? "",
    theme: row.theme ?? "",
    alternativeSpeakers: row.alternativeSpeakers ? row.alternativeSpeakers.split("|").filter(Boolean) : [],
    alternativeSources: row.alternativeSources ? row.alternativeSources.split("|").filter(Boolean) : [],
    alternativeQuotes: row.alternativeQuotes ? row.alternativeQuotes.split("|").filter(Boolean) : []
  });
  if (!quoteResult.success) throw new Error(`Invalid CSV quote on row ${lineIndex + 2}: ${quoteResult.error.issues[0]?.message ?? "check the fields"}`);
  return { id: `imported-quote-${lineIndex + 1}`, quote: quoteResult.data, drafts: generateDraftsForImport(quoteResult.data) };
  });
  return { title: "Imported quote pack", description: "Imported from CSV", quotes: entries };
}

function generateDraftsForImport(quote: Quote): QuestionDraft[] {
  // Import creates drafts through the same domain generator used by the authoring form.
  // The dynamic import is avoided so this repository remains usable in browser code.
  const category = quote.speakerCategory === "prophet" ? "Prophet" : quote.speakerCategory === "princess" ? "Princess" : quote.speakerCategory === "other_real_person" ? "Other real person" : "Other fictional character";
  return [
    { id: "category", type: "category", prompt: "Was this said by a prophet, princess, or another type of speaker?", options: [category, "Prophet", "Princess", "Other fictional character"].filter((item, index, all) => all.indexOf(item) === index).slice(0, 4), correctAnswer: category, reviewed: false },
    { id: "speaker", type: "speaker", prompt: "Who actually said this quotation?", options: [quote.speakerName, ...quote.alternativeSpeakers].slice(0, 4), correctAnswer: quote.speakerName, reviewed: false },
    { id: "authentic_quote", type: "authentic_quote", prompt: "Which of these is the authentic quotation?", options: [quote.text, ...quote.alternativeQuotes].slice(0, 4), correctAnswer: quote.text, reviewed: false },
    { id: "year_or_decade", type: "year_or_decade", prompt: "Which year is associated with this quotation?", options: [String(quote.year), String(quote.year - 10), String(quote.year + 10)], correctAnswer: String(quote.year), reviewed: false },
    { id: "source", type: "source", prompt: "Where did this quotation come from?", options: [quote.sourceTitle, ...quote.alternativeSources].slice(0, 4), correctAnswer: quote.sourceTitle, reviewed: false }
  ];
}
