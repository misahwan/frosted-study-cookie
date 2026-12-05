export interface YouTubeIngestResult {
  videoId: string;
  canonicalUrl: string;
  title: string;
  author: string;
  thumbnailUrl: string;
  transcriptText: string;
  hasTranscript: boolean;
  warning?: string;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[\w-]{11}$/.test(vParam)) return vParam;

      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
        return /^[\w-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    // Fall through to regex check
  }

  const match = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);
  return match ? match[1] : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\n+/g, ' ')
    .trim();
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function groupTranscriptSegments(segments: { startSec: number; text: string }[]): string {
  if (segments.length === 0) return '';

  const paragraphs: string[] = [];
  let currentGroup: string[] = [];
  let groupStart = segments[0].startSec;

  for (const seg of segments) {
    const text = seg.text.trim();
    if (!text) continue;

    if (seg.startSec - groupStart >= 120 && currentGroup.length > 0) {
      paragraphs.push(`Segment [${formatTimestamp(groupStart)}]\n${currentGroup.join(' ')}`);
      currentGroup = [text];
      groupStart = seg.startSec;
    } else {
      currentGroup.push(text);
    }
  }

  if (currentGroup.length > 0) {
    paragraphs.push(`Segment [${formatTimestamp(groupStart)}]\n${currentGroup.join(' ')}`);
  }

  return paragraphs.join('\n\n');
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function ingestYouTubeVideo(rawUrl: string): Promise<YouTubeIngestResult> {
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    throw new Error('Please enter a valid YouTube video URL (e.g., https://www.youtube.com/watch?v=...).');
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let title = `YouTube Video (${videoId})`;
  let author = 'YouTube Creator';
  let transcriptText = '';
  let hasTranscript = false;
  let warning: string | undefined;

  // 1. Fetch oEmbed metadata
  try {
    const oembedRes = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      6000
    );
    if (oembedRes.ok) {
      const data = (await oembedRes.json()) as { title?: string; author_name?: string };
      if (data.title) title = data.title;
      if (data.author_name) author = data.author_name;
    }
  } catch {
    // Non-fatal: continue to watch page
  }

  // 2. Attempt to extract captions from watch page
  try {
    const pageRes = await fetchWithTimeout(canonicalUrl, 8000);
    if (pageRes.ok) {
      const html = await pageRes.text();
      if (title.startsWith('YouTube Video (')) {
        const titleMatch = html.match(/<title>(.+?) - YouTube<\/title>/);
        if (titleMatch?.[1]) {
          title = decodeHtmlEntities(titleMatch[1]);
        }
      }

      const captionMatch = html.match(/"captionTracks":(\[.*?\])/);
      if (captionMatch?.[1]) {
        const tracks = JSON.parse(captionMatch[1]) as Array<{
          baseUrl: string;
          languageCode: string;
          kind?: string;
        }>;
        const preferred =
          tracks.find((t) => t.languageCode === 'en' && !t.kind) ??
          tracks.find((t) => t.languageCode.startsWith('en')) ??
          tracks[0];

        if (preferred?.baseUrl) {
          const capRes = await fetchWithTimeout(preferred.baseUrl, 7000);
          if (capRes.ok) {
            const xml = await capRes.text();
            const segments: { startSec: number; text: string }[] = [];
            const regex = /<text start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/g;
            let m: RegExpExecArray | null;
            while ((m = regex.exec(xml)) !== null) {
              const startSec = Number(m[1]) || 0;
              const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ''));
              if (text) segments.push({ startSec, text });
            }
            if (segments.length > 0) {
              transcriptText = groupTranscriptSegments(segments);
              hasTranscript = true;
            }
          }
        }
      }
    }
  } catch {
    // Network or caption parsing failed; handled gracefully below
  }

  if (!hasTranscript) {
    warning =
      'Captions were unavailable for this video. A study block was created from the video metadata — you can optionally paste notes or a transcript to enrich quizzes.';
    transcriptText = `Video Study Source: ${title}\nCreator: ${author}\nURL: ${canonicalUrl}\n\nKey Focus:\nWatch "${title}" by ${author} carefully while taking structured notes on core definitions, main arguments, step-by-step examples, and takeaways.`;
  }

  return {
    videoId,
    canonicalUrl,
    title,
    author,
    thumbnailUrl,
    transcriptText,
    hasTranscript,
    warning,
  };
}
