export function formatCount(value: number): string {
  if (value >= 1_000_000) {
    const v = value / 1_000_000;
    const label = v >= 10 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, "");
    return `${label}M`;
  }
  if (value >= 1_000) {
    const v = value / 1_000;
    const label = v >= 10 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, "");
    return `${label}K`;
  }
  return value.toLocaleString("en-US");
}

export function formatFullCount(value: number): string {
  return value.toLocaleString("en-US");
}