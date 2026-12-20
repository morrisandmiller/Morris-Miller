import { isSnowSeason } from "../lib/season";

export function SnowCap() {
  if (!isSnowSeason()) return null;

  return <span className="snow-cap snow-cap--initial" aria-hidden="true" />;
}
