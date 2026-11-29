import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AppSettings, CarProfile, ManualPage, ManualSearchHit, StoredManual } from '../types/obd';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function parsePdfManual(
  file: File,
  carId: string,
  onProgress?: (page: number, total: number) => void
): Promise<StoredManual> {
  const buffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pages: ManualPage[] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      pages.push({ page: p, text });
    }
    onProgress?.(p, doc.numPages);
  }

  return {
    id: `${carId}-${Date.now()}`,
    carId,
    fileName: file.name,
    uploadedAt: Date.now(),
    pageCount: doc.numPages,
    pages,
  };
}

export function searchManuals(manuals: StoredManual[], query: string, maxHits = 8): ManualSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const hits: ManualSearchHit[] = [];
  for (const manual of manuals) {
    for (const p of manual.pages) {
      const idx = p.text.toLowerCase().indexOf(q);
      if (idx !== -1) {
        const start = Math.max(0, idx - 90);
        const end = Math.min(p.text.length, idx + q.length + 180);
        const snippet = (start > 0 ? '...' : '') + p.text.slice(start, end) + (end < p.text.length ? '...' : '');
        hits.push({
          manualId: manual.id,
          fileName: manual.fileName,
          page: p.page,
          snippet,
        });
        if (hits.length >= maxHits) return hits;
      }
    }
  }
  return hits;
}

export async function askAiForRepairGuide(
  settings: AppSettings,
  car: CarProfile,
  dtcCode: string,
  manualHits: ManualSearchHit[]
): Promise<string> {
  if (settings.aiProvider === 'none' || !settings.aiApiKey.trim()) {
    throw new Error('Configure an AI provider and API key in Settings to use online AI repair summaries.');
  }

  const context =
    manualHits.length > 0
      ? manualHits.map((h) => `[${h.fileName} p.${h.page}]: ${h.snippet}`).join('\n')
      : 'No matching pages found in local PDF manuals.';

  const prompt = `You are a master Mitsubishi mechanic.
Vehicle: ${car.year} ${car.make} ${car.model} (${car.engine})
Trouble Code: ${dtcCode}
Manual Excerpts:
${context}

Provide a concise, practical diagnosis and step-by-step fix checklist for this exact vehicle.`;

  if (settings.aiProvider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(settings.aiApiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    if (!res.ok) throw new Error(`Gemini API error (${res.status})`);
    const json = await res.json();
    return json.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No response from Gemini.';
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.aiApiKey.trim()}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API error (${res.status})`);
  const json = await res.json();
  return json.choices?.[0]?.message?.content ?? 'No response from OpenAI.';
}
