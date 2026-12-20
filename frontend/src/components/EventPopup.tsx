import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listActiveSaleEvents } from "../lib/db";
import { resolveApiAssetUrl } from "../lib/api";
import type { SaleEvent } from "../types";

const EVENT_POPUP_SESSION_KEY = "mc-event-popup";

export function EventPopup() {
  const [event, setEvent] = useState<SaleEvent | null>(null);

  useEffect(() => {
    let active = true;
    listActiveSaleEvents()
      .then((events) => {
        if (!active) return;
        const nextEvent = events.find((item) => item.posterUrl);
        if (!nextEvent) return;
        const sessionKey = `${EVENT_POPUP_SESSION_KEY}:${nextEvent.id}`;
        if (window.sessionStorage.getItem(sessionKey) !== "1") {
          setEvent(nextEvent);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const dismiss = () => {
    if (event) {
      window.sessionStorage.setItem(
        `${EVENT_POPUP_SESSION_KEY}:${event.id}`,
        "1"
      );
    }
    setEvent(null);
  };

  if (!event) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${event.title} sale`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/70 p-4"
    >
      <div className="relative max-h-[92vh] max-w-lg overflow-hidden rounded border border-ruleLine bg-newsprint shadow-2xl">
        <button
          type="button"
          aria-label="Close sale event"
          onClick={dismiss}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded bg-newsprint/95 text-xl text-ink shadow cursor-pointer"
        >
          &times;
        </button>
        {event.posterUrl ? (
        <Link
          to="/#catalog"
          onClick={dismiss}
          aria-label={`Shop ${event.title} sale`}
          className="block cursor-pointer"
        >
            <img
              src={resolveApiAssetUrl(event.posterUrl)}
              alt={`${event.title} sale poster`}
              className="max-h-[92vh] w-full object-contain"
            />
        </Link>
        ) : null}
      </div>
    </div>
  );
}
