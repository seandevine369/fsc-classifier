import OpenAI from "openai";
import { z, ZodType } from "zod";

const client = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
  defaultHeaders: {
    "HTTP-Referer": "http://localhost:3000",
    "X-Title": "FSC Classifier",
  },
});

export const MODEL = "anthropic/claude-sonnet-4.5";

async function callModel(opts: {
  system: string;
  user: string;
  maxTokens: number;
  temperature: number;
  extraInstruction?: string;
}): Promise<{ raw: string; finishReason: string | undefined }> {
  const systemWithExtra = opts.extraInstruction
    ? `${opts.system}\n\nIMPORTANT: ${opts.extraInstruction}`
    : opts.system;
  const res = await client.chat.completions.create({
    model: MODEL,
    temperature: opts.temperature,
    max_tokens: opts.maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: systemWithExtra },
      { role: "user", content: opts.user },
    ],
  });
  return {
    raw: res.choices[0]?.message?.content ?? "",
    finishReason: res.choices[0]?.finish_reason,
  };
}

function tryParseJSON(raw: string): unknown | null {
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      try { return JSON.parse(match[1]); } catch { /* fall through */ }
    }
    return null;
  }
}

export async function chatJSON<T>(opts: {
  system: string;
  user: string;
  schema: ZodType<T>;
  maxTokens?: number;
  temperature?: number;
}): Promise<T> {
  const temperature = opts.temperature ?? 0.2;
  const baseMax = opts.maxTokens ?? 2000;

  // First attempt.
  let { raw, finishReason } = await callModel({
    system: opts.system,
    user: opts.user,
    maxTokens: baseMax,
    temperature,
  });
  let parsed = tryParseJSON(raw);

  // If the first call ran out of tokens or produced invalid JSON, retry once
  // with a larger budget AND an explicit instruction to be concise. This
  // handles verbose companies (huge product catalogs) gracefully.
  if (parsed === null && finishReason === "length") {
    const retry = await callModel({
      system: opts.system,
      user: opts.user,
      maxTokens: Math.min(baseMax * 2, 8000),
      temperature,
      extraInstruction:
        "Your previous response was cut off. Be more concise: cap every array at 15 items (merge near-duplicates), summary under 3 sentences. Return valid JSON only.",
    });
    raw = retry.raw;
    finishReason = retry.finishReason;
    parsed = tryParseJSON(raw);
  }

  if (parsed === null) {
    if (finishReason === "length") {
      throw new Error("Model response exceeded token budget even after retry. Input may be too large.");
    }
    throw new Error(`Model returned non-JSON:\n${raw.slice(0, 500)}${raw.length > 500 ? "…" : ""}`);
  }
  return opts.schema.parse(parsed);
}

export { z };
