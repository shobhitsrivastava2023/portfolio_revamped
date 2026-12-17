const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";

/** An access token, or why there isn't one. */
export async function getAccessToken(): Promise<{ token: string } | { error: string }> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const refreshToken = process.env.SPOTIFY_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    return { error: "Spotify not configured" };
  }

  const response = await fetch(SPOTIFY_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    // e.g. invalid_grant "Refresh token revoked": visit /api/spotify/auth and replace SPOTIFY_REFRESH_TOKEN.
    const body = (await response.json().catch(() => ({}))) as { error?: string; error_description?: string };
    const reason = `Spotify token refresh failed: ${body.error ?? response.status}${body.error_description ? ` (${body.error_description})` : ""}`;
    console.error(reason);
    return { error: reason };
  }

  const data = (await response.json()) as { access_token: string };
  return { token: data.access_token };
}

