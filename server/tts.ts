import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { GoogleGenAI } from '@google/genai';

export type TtsLang = 'ta-IN' | 'en-IN';

export interface TtsSynthesisResult {
  buffer: Buffer;
  contentType: string;
  engine: 'msedge-tts' | 'gemini-3.8-flash-lite-tts';
  cached: boolean;
}

interface CacheEntry {
  buffer: Buffer;
  contentType: string;
  engine: 'msedge-tts' | 'gemini-3.8-flash-lite-tts';
}

const MAX_CACHE_ENTRIES = 100;
const ttsCache = new Map<string, CacheEntry>();

let cachedGeminiClient: GoogleGenAI | null = null;

function getGeminiTtsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedGeminiClient;
}

function getFromLruCache(key: string): CacheEntry | null {
  const hit = ttsCache.get(key);
  if (!hit) return null;
  // Promote to MRU by re-inserting at the end
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

function setInLruCache(key: string, entry: CacheEntry): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttsCache.delete(oldestKey);
    }
  }
  ttsCache.set(key, entry);
}

/**
 * Escapes XML special characters before passing text into SSML-based neural TTS.
 */
export function sanitizeTtsXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Wraps raw 16-bit mono little-endian PCM into a valid 44-byte RIFF/WAV buffer
 * if the returned audio bytes do not already contain a WAV/MP3 container header.
 */
function ensurePlayableWavBuffer(rawBytes: Buffer, mimeType = ''): { buffer: Buffer; contentType: string } {
  const magic4 = rawBytes.subarray(0, 4).toString('ascii');
  if (magic4 === 'RIFF') {
    return { buffer: rawBytes, contentType: 'audio/wav' };
  }
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) {
    return { buffer: rawBytes, contentType: 'audio/mpeg' };
  }

  // Parse sample rate from mimeType like "audio/L16;codec=pcm;rate=24000" (default 24000 Hz)
  const rateMatch = mimeType.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = rawBytes.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return {
    buffer: Buffer.concat([header, rawBytes]),
    contentType: 'audio/wav',
  };
}

/**
 * Primary ₹0 Neural Voice Engine: Microsoft Edge Neural TTS
 * - Tamil: ta-IN-ValluvarNeural (authentic Tamil Nadu male voice)
 * - English (India): en-IN-PrabhatNeural
 */
async function synthesizeWithMsEdge(cleanText: string, lang: TtsLang): Promise<Buffer> {
  const voiceName = lang === 'ta-IN' ? 'ta-IN-ValluvarNeural' : 'en-IN-PrabhatNeural';
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 6500,
    synthesisTimeoutMs: 12000,
  });

  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanText);

    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('msedge-tts synthesis stream timeout'));
      }, 12500);

      audioStream.on('data', (chunk: Buffer | Uint8Array) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      audioStream.on('end', () => {
        clearTimeout(timeout);
        resolve();
      });
      audioStream.on('error', (err: Error) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    const combined = Buffer.concat(chunks);
    if (combined.length === 0) {
      throw new Error('msedge-tts returned empty audio buffer');
    }
    return combined;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

/**
 * Backup ₹0 Neural Voice Engine: Gemini TTS via existing server-side GEMINI_API_KEY
 */
async function synthesizeWithGeminiBackup(
  rawText: string,
  lang: TtsLang
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const ai = getGeminiTtsClient();
  if (!ai) return null;

  const styleGuidance =
    lang === 'ta-IN'
      ? 'Natural, clear Tamil Nadu male civic helpline operator pronouncing Tamil authentically and acronyms (OTP, PCN, PIN, SMS) clearly'
      : 'Clear, warm Indian English civic helpline operator pronouncing acronyms (OTP, PCN, PIN, SMS) clearly';

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: rawText,
            speechMetadata: {
              style: styleGuidance,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Charon' },
        },
      },
    },
  });

  const inlinePart = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  const base64Audio = inlinePart?.inlineData?.data;
  const mimeType = inlinePart?.inlineData?.mimeType || 'audio/L16;codec=pcm;rate=24000';
  if (!base64Audio) return null;

  const decoded = Buffer.from(base64Audio, 'base64');
  if (decoded.length === 0) return null;

  return ensurePlayableWavBuffer(decoded, mimeType);
}

/**
 * Synthesizes natural neural speech with in-memory LRU caching (max 100 entries).
 * Tries msedge-tts first (₹0, zero API key), then Gemini TTS fallback, else returns null (503).
 */
export async function synthesizeNeuralSpeech(
  text: string,
  lang: TtsLang
): Promise<TtsSynthesisResult | null> {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 900);
  if (!normalized) return null;

  const cacheKey = `${lang}:${normalized}`;
  const cached = getFromLruCache(cacheKey);
  if (cached) {
    return {
      ...cached,
      cached: true,
    };
  }

  // 1. Primary Engine: msedge-tts (ta-IN-ValluvarNeural / en-IN-PrabhatNeural)
  try {
    const xmlSafe = sanitizeTtsXml(normalized);
    const mp3Buffer = await synthesizeWithMsEdge(xmlSafe, lang);
    const entry: CacheEntry = {
      buffer: mp3Buffer,
      contentType: 'audio/mpeg',
      engine: 'msedge-tts',
    };
    setInLruCache(cacheKey, entry);
    return { ...entry, cached: false };
  } catch (edgeErr) {
    console.warn(
      '[TTS] msedge-tts unavailable, attempting Gemini TTS backup:',
      edgeErr instanceof Error ? edgeErr.message : String(edgeErr)
    );
  }

  // 2. Backup Engine: gemini-3.8-flash-lite-tts
  try {
    const geminiAudio = await synthesizeWithGeminiBackup(normalized, lang);
    if (geminiAudio) {
      const entry: CacheEntry = {
        buffer: geminiAudio.buffer,
        contentType: geminiAudio.contentType,
        engine: 'gemini-3.8-flash-lite-tts',
      };
      setInLruCache(cacheKey, entry);
      return { ...entry, cached: false };
    }
  } catch (geminiErr) {
    console.warn(
      '[TTS] Gemini TTS backup unavailable, signaling offline browser fallback (503):',
      geminiErr instanceof Error ? geminiErr.message : String(geminiErr)
    );
  }

  return null;
}
