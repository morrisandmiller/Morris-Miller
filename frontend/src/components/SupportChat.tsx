import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent
} from "react";
import { useAuth } from "../context/AuthContext";
import { useStore } from "../context/StoreContext";
import {
  createSupportConversation,
  getSupportConversation,
  sendCustomerSupportMessage
} from "../lib/db";
import type { SupportConversation } from "../types";

const CONVERSATION_STORAGE_KEY = "mc-support-conversation-v1";
const CHAT_POSITION_KEY = "mc-support-chat-position-v1";

interface ChatPosition {
  x: number;
  y: number;
}

function readChatPosition(): ChatPosition {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CHAT_POSITION_KEY) || "null") as Partial<ChatPosition> | null;
    return parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)
      ? { x: parsed.x as number, y: parsed.y as number }
      : { x: 0, y: 0 };
  } catch {
    return { x: 0, y: 0 };
  }
}

interface StoredSupportRef {
  id: string;
  guestToken?: string;
}

function readStoredRef(storageKey: string): StoredSupportRef | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw) as Partial<StoredSupportRef>;
      return parsed.id ? { id: parsed.id, guestToken: parsed.guestToken } : null;
    }
    return { id: raw };
  } catch {
    return null;
  }
}

export function SupportChat() {
  const { user } = useAuth();
  const { isBagOpen, isProductModalOpen } = useStore();
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState<SupportConversation | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState(user?.name || "");
  const [customerEmail, setCustomerEmail] = useState(user?.email || "");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(() =>
    window.matchMedia("(max-width: 639px)").matches
  );
  const [chatPosition, setChatPosition] = useState<ChatPosition>(() => readChatPosition());
  const widgetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startLeft: number;
    startTop: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const storageKey = `${CONVERSATION_STORAGE_KEY}:${user?.id || "guest"}`;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 639px)");
    const updateMobile = () => setIsMobile(mediaQuery.matches);
    updateMobile();
    mediaQuery.addEventListener("change", updateMobile);
    return () => mediaQuery.removeEventListener("change", updateMobile);
  }, []);

  useEffect(() => {
    if (user) {
      setCustomerName(user.name);
      if (user.email) setCustomerEmail(user.email);
    }
  }, [user]);

  const loadConversation = useCallback(
    async (id: string, token?: string | null) => {
      const next = await getSupportConversation(id, {
        isAuthenticated: Boolean(user),
        guestToken: token
      });
      setConversation(next);
      setConversationId(next.id);
    },
    [user]
  );

  useEffect(() => {
    setConversation(null);
    setConversationId(null);
    setGuestToken(null);
    try {
      const stored = readStoredRef(storageKey);
      if (stored) {
        setConversationId(stored.id);
        setGuestToken(stored.guestToken ?? null);
        setLoading(true);
        void loadConversation(stored.id, stored.guestToken)
          .catch(() => {
            window.localStorage.removeItem(storageKey);
            setConversationId(null);
            setGuestToken(null);
          })
          .finally(() => setLoading(false));
      }
    } catch {
      setError("Support chat storage is unavailable in this browser.");
    }
  }, [loadConversation, storageKey]);

  useEffect(() => {
    if (!open || !conversationId) return;
    const poll = window.setInterval(() => {
      void loadConversation(conversationId, guestToken).catch(() => {
        setError("Support replies could not be refreshed.");
      });
    }, 5_000);
    return () => window.clearInterval(poll);
  }, [open, conversationId, guestToken, loadConversation]);

  const handleStart = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const next = await createSupportConversation(
        {
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          message: message.trim()
        },
        Boolean(user)
      );
      setConversation(next);
      setConversationId(next.id);
      setGuestToken(next.guestToken ?? null);
      setMessage("");
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ id: next.id, guestToken: next.guestToken })
        );
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start support chat.");
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    if (!conversationId || !message.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const next = await sendCustomerSupportMessage(conversationId, message.trim(), {
        isAuthenticated: Boolean(user),
        guestToken
      });
      setConversation(next);
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your message.");
    } finally {
      setLoading(false);
    }
  };

  const handleNewChat = () => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    setConversation(null);
    setConversationId(null);
    setGuestToken(null);
    setError(null);
  };

  const handleDragStart = (event: PointerEvent<HTMLButtonElement>) => {
    if (!isMobile || !event.isPrimary) return;
    const rect = widgetRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      originX: chatPosition.x,
      originY: chatPosition.y,
      moved: false
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleDragMove = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!isMobile || !drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 6) return;
    drag.moved = true;

    const widget = widgetRef.current;
    if (!widget) return;
    const width = widget.offsetWidth;
    const height = widget.offsetHeight;
    const left = Math.min(Math.max(8, drag.startLeft + deltaX), window.innerWidth - width - 8);
    const top = Math.min(Math.max(8, drag.startTop + deltaY), window.innerHeight - height - 8);
    setChatPosition({
      x: drag.originX + left - drag.startLeft,
      y: drag.originY + top - drag.startTop
    });
  };

  const handleDragEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
      try {
        window.localStorage.setItem(CHAT_POSITION_KEY, JSON.stringify(chatPosition));
      } catch {
        // Keep the current position for this page when storage is unavailable.
      }
    }
    dragRef.current = null;
  };

  if (isMobile && (isBagOpen || isProductModalOpen)) return null;

  return (
    <div
      ref={widgetRef}
      style={{ transform: isMobile ? `translate3d(${chatPosition.x}px, ${chatPosition.y}px, 0)` : undefined }}
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-3 z-50 sm:bottom-6 sm:right-6"
    >
      {open && (
        <section
          aria-label="Customer support chat"
          className="mb-3 flex h-[min(520px,calc(100vh-110px))] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded border border-ruleLine bg-newsprint shadow-2xl"
        >
          <header className="flex items-center justify-between border-b border-ruleLine bg-ink px-4 py-3 text-newsprint">
            <div>
              <p className="text-sm font-semibold">Morris Miller Support</p>
              <p className="text-[10px] text-newsprint/70">
                {conversation?.status === "resolved"
                  ? "Resolved • send a message to reopen"
                  : "We usually reply shortly"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {conversation && (
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="rounded border border-newsprint/30 px-2 py-1 text-[10px] text-newsprint/90 hover:bg-newsprint/10 cursor-pointer"
                >
                  New chat
                </button>
              )}
              <button
                type="button"
                aria-label="Close support chat"
                onClick={() => setOpen(false)}
                className="px-2 text-xl leading-none text-newsprint/80 hover:text-newsprint cursor-pointer"
              >
                ×
              </button>
            </div>
          </header>

          {error && (
            <p className="border-b border-[#DFC09C] bg-[#F7EAD9] px-4 py-2 text-xs text-[#8A3912]">
              {error}
            </p>
          )}

          {!conversation ? (
            <form onSubmit={handleStart} className="flex-1 space-y-3 overflow-y-auto p-4">
              <p className="text-xs text-inkMuted">
                Tell us how we can help. Our customer desk replies here directly.
              </p>
              <label className="block text-xs">
                <span className="mb-1 block text-inkMuted">Name</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  className="w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-inkMuted">Email</span>
                <input
                  required
                  type="email"
                  maxLength={120}
                  value={customerEmail}
                  onChange={(event) => setCustomerEmail(event.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block text-inkMuted">How can we help?</span>
                <textarea
                  required
                  minLength={2}
                  maxLength={2000}
                  rows={5}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  className="w-full resize-none rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2"
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded bg-rust px-4 py-2.5 text-xs font-semibold text-newsprint hover:bg-rustHover disabled:opacity-50 cursor-pointer"
              >
                {loading ? "Starting…" : "Start conversation"}
              </button>
            </form>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto bg-newsprintWarm/40 p-4">
                {conversation.messages.map((item) => (
                  <div
                    key={item.id}
                    className={`flex ${item.sender === "customer" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[82%] rounded px-3 py-2 text-xs ${
                        item.sender === "customer"
                          ? "bg-rust text-newsprint"
                          : "border border-ruleLine bg-newsprint text-ink"
                      }`}
                    >
                      <p>{item.text}</p>
                      <p className="mt-1 text-[9px] opacity-60">
                        {new Date(item.createdAt).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit"
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSend} className="flex gap-2 border-t border-ruleLine p-3">
                <input
                  required
                  maxLength={2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Type your message…"
                  className="min-w-0 flex-1 rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded bg-ink px-4 text-xs font-semibold text-newsprint disabled:opacity-50 cursor-pointer"
                >
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      )}

      <button
        type="button"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        onClick={() => {
          if (suppressClickRef.current) return;
          setOpen((current) => !current);
        }}
        aria-label={open ? "Close support chat" : "Open support chat"}
        aria-expanded={open}
        className={`support-chat-toggle ml-auto flex h-14 items-center gap-2 rounded-full bg-rust px-4 text-xs font-semibold text-newsprint shadow-lg hover:bg-rustHover cursor-pointer ${isMobile ? "touch-none cursor-grab active:cursor-grabbing" : ""}`}
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.42-4.03 8-9 8a9.8 9.8 0 0 1-4-.84L3 21l1.55-4.03A7.5 7.5 0 0 1 3 12c0-4.42 4.03-8 9-8s9 3.58 9 8Z" />
        </svg>
        <span className="support-chat-label whitespace-nowrap">{open ? "Close" : "Chat with us"}</span>
      </button>
    </div>
  );
}
