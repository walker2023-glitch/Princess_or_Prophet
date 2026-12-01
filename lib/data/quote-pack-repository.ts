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
};

export type LocalQuotePack = QuotePackSummary & {
  quote: Quote;
  drafts: QuestionDraft[];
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
    return JSON.parse(raw) as LocalQuotePack[];
  } catch {
    return [];
  }
}

function writeLocalRecords(packs: LocalQuotePack[]) {
  window.localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(packs));
}

function summaryFor(input: { id: string; title: string; description: string; quote: Quote; drafts: QuestionDraft[]; updatedAt: string }): LocalQuotePack {
  const playableQuestionCount = input.drafts.filter((draft) => draft.reviewed).length;
  return {
    id: input.id,
    title: input.title,
    description: input.description,
    status: playableQuestionCount === input.drafts.length && input.drafts.length > 0 ? "ready" : "draft",
    quoteCount: 1,
    playableQuestionCount,
    updatedAt: input.updatedAt,
    quote: input.quote,
    drafts: input.drafts
  };
}

function writeLocal(packs: QuotePackSummary[]) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(packs));
}

export async function listQuotePacks(): Promise<QuotePackSummary[]> {
  const client = getSupabaseBrowserClient();
  if (!client) {
    return readLocalRecords().map(({ quote, drafts, ...summary }) => summary);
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
  const isReady = input.drafts.length > 0 && input.drafts.every((draft) => draft.reviewed);

  if (!client) {
    const now = new Date().toISOString();
    const pack = summaryFor({
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()),
      title: input.title,
      description: input.description,
      quote: input.quote,
      drafts: input.drafts,
      updatedAt: now
    });
    const records = readLocalRecords();
    writeLocalRecords([pack, ...records.filter((item) => item.id !== pack.id)]);
    writeLocal(readLocalRecords().map(({ quote, drafts, ...summary }) => summary));
    return pack;
  }

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) throw new Error("Sign in as a teacher before saving quote packs.");

  const { data: pack, error: packError } = await (client as any)
    .from("quote_packs")
    .insert({ owner_id: userData.user.id, title: input.title, description: input.description, status: isReady ? "ready" : "draft" })
    .select("id,title,description,status,updated_at")
    .single();

  if (packError || !pack) throw packError ?? new Error("Could not create quote pack.");

  const { data: quote, error: quoteError } = await client
    .from("quotes")
    .insert({
      quote_pack_id: pack.id,
      text: input.quote.text,
      speaker_name: input.quote.speakerName,
      speaker_category: input.quote.speakerCategory,
      year: input.quote.year,
      source_title: input.quote.sourceTitle,
      source_type: input.quote.sourceType,
      source_url: input.quote.sourceUrl,
      explanation: input.quote.explanation,
      theme: input.quote.theme,
      verification_status: isReady ? "teacher_verified" : "draft",
      copyright_notes: ""
    })
    .select("id")
    .single();

  if (quoteError || !quote) throw quoteError ?? new Error("Could not save quote.");

  const { error: variationError } = await client.from("question_variations").insert(
    input.drafts.map((draft) => ({
      quote_id: quote.id,
      question_type: draft.type,
      prompt: draft.prompt,
      answer_options: draft.options,
      correct_answer: draft.correctAnswer,
      enabled: true,
      reviewed: draft.reviewed
    }))
  );

  if (variationError) throw variationError;

  return {
    id: pack.id,
    title: pack.title,
    description: pack.description,
    status: isReady ? "ready" : "draft",
    quoteCount: 1,
    playableQuestionCount: input.drafts.filter((draft) => draft.reviewed).length,
    updatedAt: pack.updated_at
  };
}

export async function getLocalQuotePack(id: string): Promise<LocalQuotePack | null> {
  if (getSupabaseBrowserClient()) return null;
  return readLocalRecords().find((pack) => pack.id === id) ?? null;
}

export async function updateLocalQuotePack(id: string, input: Pick<QuotePackInput, "title" | "description" | "quote" | "drafts">): Promise<QuotePackSummary> {
  if (getSupabaseBrowserClient()) throw new Error("Editing local quote packs is only available in demo mode.");
  const current = await getLocalQuotePack(id);
  if (!current) throw new Error("Quote pack was not found.");
  const updated = summaryFor({ ...input, id, updatedAt: new Date().toISOString() });
  const records = readLocalRecords().map((pack) => (pack.id === id ? updated : pack));
  writeLocalRecords(records);
  writeLocal(records.map(({ quote, drafts, ...summary }) => summary));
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
    drafts: current.drafts.map((draft) => ({ ...draft }))
  });
  const records = readLocalRecords();
  writeLocalRecords([copy, ...records]);
  writeLocal([copy, ...records].map(({ quote, drafts, ...summary }) => summary));
  return copy;
}

export async function deleteLocalQuotePack(id: string): Promise<void> {
  if (getSupabaseBrowserClient()) throw new Error("Deleting local quote packs is only available in demo mode.");
  const records = readLocalRecords().filter((pack) => pack.id !== id);
  writeLocalRecords(records);
  writeLocal(records.map(({ quote, drafts, ...summary }) => summary));
}

export async function saveImportedLocalQuotePack(pack: Pick<LocalQuotePack, "title" | "description" | "quote" | "drafts">): Promise<QuotePackSummary> {
  return saveQuotePack(pack);
}

export function exportQuotePackJson(pack: LocalQuotePack): string {
  return JSON.stringify({ format: "prophets-or-princesses.quote-pack", version: 1, ...pack }, null, 2);
}

export function exportQuotePackCsvTemplate(): string {
  return "text,speakerName,speakerCategory,year,sourceTitle,sourceType,sourceUrl,explanation,theme,alternativeSpeakers,alternativeSources,alternativeQuotes\n";
}

export function parseQuotePackJson(raw: string): Pick<LocalQuotePack, "title" | "description" | "quote" | "drafts"> {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object") throw new Error("The file must contain a quote-pack object.");
  const record = value as Record<string, unknown>;
  const quoteResult = quoteSchema.safeParse(record.quote);
  if (!quoteResult.success) throw new Error(`Invalid quote: ${quoteResult.error.issues[0]?.message ?? "check the fields"}`);
  if (typeof record.title !== "string" || !record.title.trim()) throw new Error("The quote pack needs a title.");
  if (!Array.isArray(record.drafts) || record.drafts.length === 0) throw new Error("The quote pack needs at least one question variation.");
  const drafts = record.drafts as QuestionDraft[];
  if (drafts.some((draft) => !draft.id || !draft.prompt || !Array.isArray(draft.options) || !draft.correctAnswer)) {
    throw new Error("Every question variation needs an id, prompt, options, and correct answer.");
  }
  return { title: record.title, description: typeof record.description === "string" ? record.description : "", quote: quoteResult.data, drafts };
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

export function parseQuoteCsv(raw: string): Pick<LocalQuotePack, "title" | "description" | "quote" | "drafts"> {
  const lines = raw.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error("CSV must include a header and at least one quote row.");
  const headers = csvFields(lines[0]);
  const values = csvFields(lines[1]);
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
  if (!quoteResult.success) throw new Error(`Invalid CSV quote: ${quoteResult.error.issues[0]?.message ?? "check the fields"}`);
  const drafts = generateDraftsForImport(quoteResult.data);
  return { title: row.title || `${quoteResult.data.speakerName} quote`, description: row.description ?? "Imported from CSV", quote: quoteResult.data, drafts };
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
