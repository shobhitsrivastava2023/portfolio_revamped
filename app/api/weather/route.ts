import { NextResponse } from "next/server";
import { HOME } from "../../lib/home";

// Weather barely changes in 15 minutes; one Open-Meteo call per window serves every visitor.
export const revalidate = 900;

export type WeatherResponse = { tempC: number; code: number; isDay: boolean } | { error: string };

export async function GET(): Promise<NextResponse<WeatherResponse>> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${HOME.latitude}&longitude=${HOME.longitude}` +
    `&current=temperature_2m,weather_code,is_day&timezone=${encodeURIComponent(HOME.timeZone)}`;
  try {
    const res = await fetch(url, { next: { revalidate } });
    if (!res.ok) return NextResponse.json({ error: `Open-Meteo ${res.status}` }, { status: 502 });
    const data = (await res.json()) as { current?: { temperature_2m: number; weather_code: number; is_day: number } };
    if (!data.current) return NextResponse.json({ error: "No current weather" }, { status: 502 });
    return NextResponse.json({
      tempC: Math.round(data.current.temperature_2m),
      code: data.current.weather_code,
      isDay: data.current.is_day === 1,
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
