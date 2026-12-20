export const FORCE_SNOW = false;

export function isSnowSeason(date = new Date()): boolean {
  if (FORCE_SNOW) return true;

  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 1) || (month === 0 && day <= 6);
}
