import { NextResponse } from "next/server";
import { getAccessToken } from "../../../lib/spotify";
import { toTrack, type SpotifyTrack, type Track } from "../now-playing/route";

// Top tracks shift over days, not minutes: let the CDN serve one answer for an hour.
// (Not route-level revalidate: the token refresh is a no-store fetch, and caching it would cache the access token.)
const CACHE_HEADERS = { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" };

const TOP_TRACKS_URL = "https://api.spotify.com/v1/me/top/tracks?time_range=short_term&limit=3";

export type TopTracksResponse = { tracks: Track[] } | { error: string };

/** My most-played tracks over roughly the last 4 weeks (Spotify's "short_term"). Needs the user-top-read scope. */
export async function GET(): Promise<NextResponse<TopTracksResponse>> {
  const auth = await getAccessToken();
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: 503 });

  const res = await fetch(TOP_TRACKS_URL, {
    headers: { Authorization: `Bearer ${auth.token}` },
    cache: "no-store",
  });
  if (!res.ok) {
    // 403 here usually means the refresh token predates user-top-read: reconnect at /api/spotify/auth.
    return NextResponse.json({ error: `Spotify top tracks ${res.status}` }, { status: 502 });
  }
  const data = (await res.json()) as { items?: SpotifyTrack[] };
  return NextResponse.json({ tracks: (data.items ?? []).map(toTrack) }, { headers: CACHE_HEADERS });
}
