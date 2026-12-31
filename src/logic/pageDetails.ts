/** Manual, local-only context for a scrapbook page; no location or weather API. */
export const WEATHER_STICKERS = [
  { label: 'Sunny', icon: '☀️' },
  { label: 'Partly cloudy', icon: '⛅' },
  { label: 'Cloudy', icon: '☁️' },
  { label: 'Rainy', icon: '🌧️' },
  { label: 'Stormy', icon: '⛈️' },
  { label: 'Snowy', icon: '❄️' },
  { label: 'Foggy', icon: '🌫️' },
  { label: 'Windy', icon: '🍃' },
  { label: 'Starry night', icon: '🌙' },
] as const;

type WeatherLabel = (typeof WEATHER_STICKERS)[number]['label'];
type PageDetails = { placeLabel?: string | null; weather?: string | null };

export function selectWeather(current: string | null | undefined, label: WeatherLabel): string | null {
  return current === label ? null : label;
}

/** Preserve arbitrary legacy weather strings and locations. They are never recaptured. */
export function hasPageDetails(details: PageDetails): boolean {
  return Boolean(details.placeLabel?.trim() || details.weather?.trim());
}

export function pageDetailsChanged(previous: PageDetails | undefined, next: PageDetails): boolean {
  return Boolean(previous) && (
    (previous?.placeLabel ?? null) !== (next.placeLabel ?? null) ||
    (previous?.weather ?? null) !== (next.weather ?? null)
  );
}
