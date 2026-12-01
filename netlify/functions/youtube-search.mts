import type { Context, Config } from "@netlify/functions";

interface YouTubeSearchResponse {
  items: Array<{
    id: { videoId: string };
    snippet: {
      title: string;
      channelTitle: string;
      thumbnails: {
        medium: { url: string };
        high: { url: string };
      };
    };
  }>;
}

interface YouTubeVideoDetailsResponse {
  items: Array<{
    id: string;
    contentDetails: {
      duration: string;
    };
    statistics: {
      viewCount: string;
    };
  }>;
}

interface VideoResult {
  id: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  duration: string;
  durationSeconds: number;
  viewCount: string;
  url: string;
}

const DEFAULT_MAX_RESULTS = 5;
const MAX_RESULTS_LIMIT = 10; // The app asks for 6; caps quota use per request
const MAX_QUERY_LENGTH = 200;

/**
 * Clamp the requested result count to 1..MAX_RESULTS_LIMIT (NaN/garbage -> default)
 */
function parseMaxResults(raw: string | null): number {
  const value = parseInt(raw ?? "", 10);
  if (!Number.isFinite(value)) return DEFAULT_MAX_RESULTS;
  return Math.min(Math.max(value, 1), MAX_RESULTS_LIMIT);
}

/**
 * The Data API returns snippet titles/channel names HTML-escaped
 * (e.g. "Rock &amp; Roll", "Don&#39;t Stop"). The client escapes text itself,
 * so pass plain text or users see the entities literally.
 */
function decodeHtmlEntities(text: string): string {
  if (!text) return "";
  return text.replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos|#39);/gi, (entity, code: string) => {
    const lower = code.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return "\"";
    if (lower === "apos") return "'";
    const num = lower.startsWith("#x") ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
    return Number.isFinite(num) && num > 0 && num <= 0x10ffff ? String.fromCodePoint(num) : entity;
  });
}

function jsonResponse(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders }
  });
}

/**
 * Parse ISO 8601 duration to seconds
 * @param duration - ISO 8601 duration string (e.g., "PT1H30M45S")
 * @returns Duration in seconds
 */
function parseDuration(duration: string): number {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;

  const hours = parseInt(match[1] || "0", 10);
  const minutes = parseInt(match[2] || "0", 10);
  const seconds = parseInt(match[3] || "0", 10);

  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Search YouTube videos and return results with full details
 */
export default async (req: Request, context: Context) => {
  // Only allow GET requests
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" }
    });
  }

  // Get API key from environment
  const apiKey = Netlify.env.get("YT_API_KEY");
  if (!apiKey) {
    console.error("YT_API_KEY environment variable not set");
    return new Response(JSON.stringify({ error: "API key not configured" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }

  // Parse query parameters
  const url = new URL(req.url);
  const query = (url.searchParams.get("q") || "").trim();
  const maxResults = parseMaxResults(url.searchParams.get("maxResults"));

  if (query.length === 0) {
    return jsonResponse({ error: "Query parameter 'q' is required" }, 400);
  }

  if (query.length > MAX_QUERY_LENGTH) {
    return jsonResponse({ error: `Query parameter 'q' must be at most ${MAX_QUERY_LENGTH} characters` }, 400);
  }

  try {
    // Step 1: Search for videos
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?` +
      `part=snippet&type=video&q=${encodeURIComponent(query)}&` +
      `maxResults=${maxResults}&key=${encodeURIComponent(apiKey)}`;

    const searchResponse = await fetch(searchUrl);

    if (!searchResponse.ok) {
      const errorText = await searchResponse.text();
      console.error("YouTube Search API error:", searchResponse.status, errorText);
      // Don't pass upstream status through as-is: a 400/403 from Google (bad key,
      // quota exceeded) is our failure, not the client's
      const status = searchResponse.status === 429 || searchResponse.status === 403 ? 503 : 502;
      return jsonResponse({
        error: "YouTube API error",
        upstreamStatus: searchResponse.status
      }, status);
    }

    const searchData: YouTubeSearchResponse = await searchResponse.json();

    // Skip malformed items (no video id) instead of crashing on them
    const items = (searchData.items || []).filter(item => item?.id?.videoId && item.snippet);

    if (items.length === 0) {
      return new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    // Step 2: Get video details (duration, view count, etc.)
    const videoIds = items.map(item => item.id.videoId).join(",");
    const detailsUrl = `https://www.googleapis.com/youtube/v3/videos?` +
      `part=contentDetails,statistics&id=${videoIds}&key=${apiKey}`;

    const detailsResponse = await fetch(detailsUrl);

    if (!detailsResponse.ok) {
      console.error("YouTube Videos API error:", detailsResponse.status);
      // Continue without details if this fails
    }

    const detailsData: YouTubeVideoDetailsResponse = detailsResponse.ok
      ? await detailsResponse.json()
      : { items: [] };
    const detailItems = Array.isArray(detailsData?.items) ? detailsData.items : [];

    // Step 3: Combine search results with details
    const results: VideoResult[] = items.map(item => {
      const videoId = item.id.videoId;
      const details = detailItems.find(d => d.id === videoId);
      const isoDuration = details?.contentDetails?.duration || "PT0S";

      return {
        id: videoId,
        title: decodeHtmlEntities(item.snippet.title),
        channelTitle: decodeHtmlEntities(item.snippet.channelTitle),
        thumbnail: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.high?.url || "",
        duration: isoDuration,
        durationSeconds: parseDuration(isoDuration),
        viewCount: details?.statistics?.viewCount || "0",
        url: `https://www.youtube.com/watch?v=${videoId}`
      };
    });

    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=300" // Cache for 5 minutes
      }
    });

  } catch (error) {
    // Log details server-side only; don't echo internal error messages to clients
    console.error("Error searching YouTube:", error);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
};

export const config: Config = {
  path: "/api/youtube-search"
};
