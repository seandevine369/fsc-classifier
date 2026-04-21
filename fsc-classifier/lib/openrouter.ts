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

export async function chatJSON<T>(opts: {
  system: string;
  user: string;
  schema: ZodType<T>;
  maxTokens?: number;
  temperature?: number;
}): Promise<T> {
  const res = await client.chat.completions.create({
    model: MODEL,
    temperature: opts.temperature ?? 0.2,
    max_tokens: opts.maxTokens ?? 2000,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ],
  });
  const raw = res.choices[0]?.message?.content ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Some providers wrap JSON in ```json ... ```; strip and retry.
    const match = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (!match) throw new Error(`Model returned non-JSON:\n${raw}`);
    parsed = JSON.parse(match[1]);
  }
  return opts.schema.parse(parsed);
}

export { z };
