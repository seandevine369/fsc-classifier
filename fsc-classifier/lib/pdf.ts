import { PDFParse } from "pdf-parse";

const MAX_CHARS = 40_000;

export async function extractPdfText(buffer: Buffer | Uint8Array): Promise<string> {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const parser = new PDFParse({ data });
  try {
    const res = await parser.getText();
    const text = (res.text || "").replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    return text.slice(0, MAX_CHARS);
  } finally {
    await parser.destroy();
  }
}
