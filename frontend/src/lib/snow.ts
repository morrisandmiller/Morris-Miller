import type { MouseEvent } from "react";
import { isSnowSeason } from "./season";

export function onSnowCapClickCapture(event: MouseEvent<HTMLElement>): void {
  if (
    !isSnowSeason() ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const element = event.currentTarget;
  const cap = element.querySelector<HTMLElement>(".snow-cap");
  if (!cap) return;

  const rect = cap.getBoundingClientRect();
  const matrix = new DOMMatrixReadOnly(getComputedStyle(cap).transform);
  const level = Math.max(0.3, Math.min(1, matrix.m22));
  cap.classList.remove("snow-cap--regrow");
  cap.classList.add("snow-cap--fallen");
  window.dispatchEvent(
    new CustomEvent("snow:burst", {
      detail: { rect, amount: Math.round(level * 24 + 4) }
    })
  );
  window.requestAnimationFrame(() => {
    cap.classList.remove("snow-cap--fallen", "snow-cap--initial");
    cap.classList.add("snow-cap--regrow");
  });
}
