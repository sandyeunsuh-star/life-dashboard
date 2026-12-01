import type {
  TemperatureBlanketBandInput,
  TemperatureBlanketBandRow,
} from "@/lib/supabase/types/temperature-blanket";

export const DEFAULT_TEMPERATURE_BLANKET_BANDS: TemperatureBlanketBandInput[] = [
  { min_temp_f: null, max_temp_f: 31, yarn_name: "Glacier", hex_color: "#7C96B2" },
  { min_temp_f: 32, max_temp_f: 36, yarn_name: "Ice Blue", hex_color: "#A8C6D3" },
  { min_temp_f: 37, max_temp_f: 41, yarn_name: "Winter Sky", hex_color: "#C7DADD" },
  { min_temp_f: 42, max_temp_f: 46, yarn_name: "Sea Glass", hex_color: "#B7D2C8" },
  { min_temp_f: 47, max_temp_f: 51, yarn_name: "Eucalyptus", hex_color: "#9ABAA8" },
  { min_temp_f: 52, max_temp_f: 56, yarn_name: "Sage", hex_color: "#8FAF8C" },
  { min_temp_f: 57, max_temp_f: 61, yarn_name: "Lichen", hex_color: "#C1C39A" },
  { min_temp_f: 62, max_temp_f: 66, yarn_name: "Oatmeal", hex_color: "#E1D2A9" },
  { min_temp_f: 67, max_temp_f: 71, yarn_name: "Wheat", hex_color: "#DCC18F" },
  { min_temp_f: 72, max_temp_f: 76, yarn_name: "Honey", hex_color: "#DDA66F" },
  { min_temp_f: 77, max_temp_f: 81, yarn_name: "Terracotta", hex_color: "#CC855C" },
  { min_temp_f: 82, max_temp_f: 86, yarn_name: "Clay", hex_color: "#C97058" },
  { min_temp_f: 87, max_temp_f: 91, yarn_name: "Rust", hex_color: "#B8594C" },
  { min_temp_f: 92, max_temp_f: 96, yarn_name: "Rose", hex_color: "#AD5664" },
  { min_temp_f: 97, max_temp_f: 99, yarn_name: "Berry", hex_color: "#995B6E" },
  { min_temp_f: 100, max_temp_f: null, yarn_name: "Plum", hex_color: "#80566B" },
];

export function fahrenheitToCelsius(fahrenheit: number): number {
  return ((fahrenheit - 32) * 5) / 9;
}

export function celsiusToFahrenheit(celsius: number): number {
  return (celsius * 9) / 5 + 32;
}

export function formatTemperature(value: number, unit: "F" | "C"): string {
  return `${Number(value.toFixed(1))}°${unit}`;
}

export function formatTemperatureBandRange(
  band: Pick<TemperatureBlanketBandRow, "min_temp_f" | "max_temp_f">,
  unit: "F" | "C",
): string {
  const { min_temp_f: min, max_temp_f: max } = band;
  if (min === null) return unit === "F" ? "< 32°F" : "< 0°C";
  if (max === null) return unit === "F" ? "100°F+" : "38°C+";
  const start = unit === "F" ? min : Math.round(fahrenheitToCelsius(min));
  const end = unit === "F" ? max : Math.round(fahrenheitToCelsius(max));
  return `${start}–${end}°${unit}`;
}

export function matchTemperatureBlanketBand(
  fahrenheit: number,
  bands: TemperatureBlanketBandRow[],
): TemperatureBlanketBandRow | undefined {
  return bands.find(
    (band) =>
      (band.min_temp_f === null || fahrenheit >= band.min_temp_f) &&
      (band.max_temp_f === null || fahrenheit <= band.max_temp_f),
  );
}
