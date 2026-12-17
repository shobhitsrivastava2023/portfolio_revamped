import { NextResponse } from "next/server";
import { getAccessToken } from "../../../lib/spotify";

const SPOTIFY_NOW_PLAYING_URL = "https://api.spotify.com/v1/me/player/currently-playing";
// Needs the user-read-recently-played scope: re-run /api/spotify/auth if the refresh token predates it.
const SPOTIFY_RECENTLY_PLAYED_URL = "https://api.spotify.com/v1/me/player/recently-played?limit=1";

export type SpotifyTrack = {
  name: string;
  duration_ms: number;
  artists: Array<{ name: string }>;
  album?: { images: Array<{ url: string; height: number }> };
  external_urls?: { spotify: string };
};

export type Track = {
  track: string;
  artists: string;
  albumArtUrl: string | null;
  trackUrl: string | null;
};

export type NowPlayingResponse =
  | ({ state: "playing"; progressMs: number; durationMs: number } & Track)
  | ({ state: "recent"; playedAt: string } & Track)
  | { state: "none" };

export function toTrack(item: SpotifyTrack): Track {
  return {
    track: item.name,
    artists: item.artists?.map((a) => a.name).join(", ") ?? "",
    albumArtUrl: [...(item.album?.images ?? [])].sort((a, b) => b.height - a.height)[0]?.url ?? null,
    trackUrl: item.external_urls?.spotify ?? null,
  };
}

async function lastPlayed(accessToken: string): Promise<NowPlayingResponse> {
  const response = await fetch(SPOTIFY_RECENTLY_PLAYED_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) return { state: "none" };
  const data = (await response.json()) as { items?: Array<{ track: SpotifyTrack; played_at: string }> };
  const last = data.items?.[0];
  if (!last) return { state: "none" };
  return { state: "recent", playedAt: last.played_at, ...toTrack(last.track) };
}

export async function GET(): Promise<NextResponse<NowPlayingResponse | { error: string }>> {
  const auth = await getAccessToken();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: 503 });
  }
  const accessToken = auth.token;

  const response = await fetch(SPOTIFY_NOW_PLAYING_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  // 204 = nothing playing; paused, podcasts and errors also fall back to the last song played.
  if (response.ok && response.status !== 204) {
    const data = (await response.json()) as { is_playing: boolean; progress_ms: number | null; item?: SpotifyTrack | null };
    if (data.is_playing && data.item) {
      return NextResponse.json({
        state: "playing",
        progressMs: data.progress_ms ?? 0,
        durationMs: data.item.duration_ms,
        ...toTrack(data.item),
      });
    }
  }

  return NextResponse.json(await lastPlayed(accessToken));
}
