import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  listSupportConversations,
  sendAdminSupportMessage,
  updateSupportConversationStatus
} from "../lib/db";
import { formatDateTimeIN } from "../lib/format";
import type { SupportConversation } from "../types";

const card = "rounded border border-ruleLine bg-newsprint";

export function SupportPage() {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await listSupportConversations();
      setConversations(next);
      setSelectedId((current) => current ?? next[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load support chats.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const filteredConversations = conversations.filter((item) =>
    statusFilter === "all" ? true : item.status === statusFilter
  );

  const selected =
    filteredConversations.find((item) => item.id === selectedId) ??
    conversations.find((item) => item.id === selectedId) ??
    null;

  const handleReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || !message.trim()) return;
    setSending(true);
    setError(null);
    try {
      const updated = await sendAdminSupportMessage(selectedId, message.trim());
      setConversations((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reply.");
    } finally {
      setSending(false);
    }
  };

  const handleToggleStatus = async (conv: SupportConversation) => {
    const nextStatus = conv.status === "resolved" ? "open" : "resolved";
    setUpdatingStatus(true);
    setError(null);
    try {
      const updated = await updateSupportConversationStatus(conv.id, nextStatus);
      setConversations((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update conversation status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ink sm:text-4xl">Customer Support</h1>
          <p className="mt-1 text-xs text-inkMuted">
            Respond to live customer and guest conversations from the storefront.
          </p>
        </div>
        <div className="flex gap-2">
          {(["all", "open", "resolved"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[36px] rounded px-3 py-1.5 text-xs capitalize cursor-pointer ${
                statusFilter === tab
                  ? "bg-ink text-newsprint font-medium"
                  : "border border-ruleLine bg-newsprint text-ink hover:border-ink"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </p>
      )}

      <div className="grid min-h-[560px] overflow-hidden rounded border border-ruleLine bg-newsprint lg:grid-cols-[340px_1fr]">
        <aside className="border-b border-ruleLine lg:border-b-0 lg:border-r">
          <div className="border-b border-ruleLine px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wider">
              Conversations ({filteredConversations.length})
            </p>
          </div>
          <div className="max-h-[260px] overflow-y-auto lg:max-h-[560px]">
            {loading && (
              <p className="p-4 text-xs text-inkMuted">Loading conversations…</p>
            )}
            {!loading && filteredConversations.length === 0 && (
              <p className="p-4 text-xs text-inkMuted">No support conversations in this view.</p>
            )}
            {filteredConversations.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => setSelectedId(conversation.id)}
                className={`w-full border-b border-ruleLine px-4 py-3 text-left cursor-pointer ${
                  selectedId === conversation.id ? "bg-newsprintWarm" : "hover:bg-newsprintWarm/60"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">{conversation.customerName}</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {conversation.status === "resolved" && (
                      <span className="rounded bg-newsprintDeep px-1.5 py-0.5 text-[9px] uppercase text-inkMuted">
                        Resolved
                      </span>
                    )}
                    {conversation.unreadByAdmin > 0 && (
                      <span className="rounded-full bg-rust px-2 py-0.5 text-[9px] text-newsprint">
                        {conversation.unreadByAdmin}
                      </span>
                    )}
                  </span>
                </span>
                <span className="mt-1 block truncate text-[10px] text-inkMuted">
                  {conversation.messages[conversation.messages.length - 1]?.text || "No messages"}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="flex min-h-[420px] flex-col">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-inkMuted">
              Select a conversation to reply.
            </div>
          ) : (
            <>
              <header className={`${card} flex flex-wrap items-center justify-between gap-2 rounded-none border-x-0 border-t-0 px-4 py-3`}>
                <div>
                  <p className="text-sm font-semibold">{selected.customerName}</p>
                  <p className="text-[10px] text-inkMuted">{selected.customerEmail}</p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-[10px] text-inkMuted">
                    Started {formatDateTimeIN(selected.createdAt)}
                  </p>
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => void handleToggleStatus(selected)}
                    className="rounded border border-ruleLine px-2.5 py-1 text-[11px] font-medium text-ink hover:border-ink disabled:opacity-50 cursor-pointer"
                  >
                    {selected.status === "resolved" ? "Reopen" : "Mark Resolved"}
                  </button>
                </div>
              </header>
              <div className="flex-1 space-y-3 overflow-y-auto bg-newsprintWarm/40 p-4">
                {selected.messages.map((item) => (
                  <div
                    key={item.id}
                    className={`flex ${item.sender === "admin" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[82%] rounded px-3 py-2 text-xs ${
                        item.sender === "admin"
                          ? "bg-ink text-newsprint"
                          : "border border-ruleLine bg-newsprint text-ink"
                      }`}
                    >
                      <p>{item.text}</p>
                      <p className="mt-1 text-[9px] opacity-60">
                        {item.senderName} · {formatDateTimeIN(item.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleReply} className="flex gap-2 border-t border-ruleLine p-3">
                <input
                  required
                  maxLength={2000}
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Reply to customer…"
                  className="min-w-0 flex-1 rounded border border-ruleLine bg-newsprintWarm/60 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="rounded bg-rust px-4 text-xs font-semibold text-newsprint disabled:opacity-50 cursor-pointer"
                >
                  {sending ? "Sending…" : "Reply"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </>
  );
}
