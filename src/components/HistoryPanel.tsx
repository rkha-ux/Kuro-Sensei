"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpenText, Check, MessageSquarePlus, PanelLeft, Pencil, Search, Trash2, X } from "lucide-react";
import { TOPIC_SCENARIOS } from "@/lib/presets";
import {
  formatChatTime,
  groupForTime,
  type HistoryGroup,
  type SavedChat,
} from "@/lib/chatHistory";

interface HistoryPanelProps {
  chats: SavedChat[];
  activeId: string;
  /** Drawer state below 1024px */
  mobileOpen: boolean;
  /** Sidebar state at 1024px and up */
  desktopOpen: boolean;
  onClose: () => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

const GROUP_ORDER: HistoryGroup[] = ["Today", "Yesterday", "Previous 7 days", "Older"];

function topicLabel(chat: SavedChat): string {
  if (chat.customTopic.trim()) return chat.customTopic.trim();
  return TOPIC_SCENARIOS.find((t) => t.id === chat.topicId)?.title ?? "Free Talk";
}

/* Same system as the rest of the app: elevation by lightness (panel #1c1c1c, active row #2a2a2a),
   no borders on panels, the active row marked by brightness, no accent on chrome. */
export function HistoryPanel({
  chats,
  activeId,
  mobileOpen,
  desktopOpen,
  onClose,
  onNew,
  onOpen,
  onRename,
  onDelete,
}: HistoryPanelProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const editRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId) editRef.current?.select();
  }, [editingId]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    const filtered = q
      ? chats.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            topicLabel(c).toLowerCase().includes(q) ||
            c.messages.some((m) => m.plainText.toLowerCase().includes(q))
        )
      : chats;
    const map = new Map<HistoryGroup, SavedChat[]>();
    for (const c of filtered) {
      const g = groupForTime(c.updatedAt, now);
      map.set(g, [...(map.get(g) ?? []), c]);
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ label: g, items: map.get(g)! }));
  }, [chats, query]);

  const commitRename = () => {
    if (editingId && draft.trim()) onRename(editingId, draft.trim());
    setEditingId(null);
  };

  return (
    <>
      {/* Backdrop for the drawer below 1024px */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close chat history"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/70 lg:hidden"
        />
      )}

      <aside
        id="chotto-history"
        aria-label="Chat history"
        className={`fixed inset-y-0 left-0 z-40 flex w-[min(85vw,300px)] flex-col bg-surface transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-[272px] lg:shrink-0 lg:translate-x-0 lg:transition-none ${
          mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full"
        } ${desktopOpen ? "lg:visible lg:flex" : "lg:hidden"}`}
      >
        <div className="flex h-12 shrink-0 items-center justify-between px-3">
          <h2 className="px-1 text-[15px] font-semibold tracking-[-0.01em] text-ink">Chats</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide chat history"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-ink lg:h-8 lg:w-8"
          >
            <X className="h-4 w-4 lg:hidden" strokeWidth={1.5} />
            <PanelLeft className="hidden h-4 w-4 lg:block" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex shrink-0 flex-col gap-2 px-3 pb-3">
          <button
            type="button"
            onClick={onNew}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-raised px-4 text-sm font-medium text-ink transition-[background-color,transform] hover:bg-control active:translate-y-px lg:h-9"
          >
            <MessageSquarePlus className="h-4 w-4" strokeWidth={1.5} />
            New chat
          </button>
          <a
            href="/app/read"
            className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-ink lg:hidden"
          >
            <BookOpenText className="h-4 w-4" strokeWidth={1.5} />
            Reading practice
          </a>
          {chats.length > 5 && (
            <label className="relative block">
              <span className="sr-only">Search chats</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                strokeWidth={1.5}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats"
                className="h-10 w-full rounded-full bg-ground pl-9 pr-3 text-sm text-ink placeholder-faint focus:outline-none focus-visible:outline-2 focus-visible:outline-ink lg:h-9"
              />
            </label>
          )}
        </div>

        <nav aria-label="Saved chats" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {chats.length === 0 ? (
            <div className="px-1 pt-2 text-sm leading-relaxed text-faint">
              <p className="text-muted">No saved chats yet.</p>
              <p className="mt-1">Send ChottoBot a message and the conversation is saved here, on this device.</p>
            </div>
          ) : groups.length === 0 ? (
            <p className="px-1 pt-2 text-sm text-faint">No chats match “{query.trim()}”.</p>
          ) : (
            groups.map((group) => (
              <section key={group.label} className="mb-3">
                <h3 className="px-2 pb-1 pt-2 text-[13px] font-medium text-faint">{group.label}</h3>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((chat) => {
                    const active = chat.id === activeId;

                    if (confirmId === chat.id) {
                      return (
                        <li key={chat.id} className="rounded-xl bg-negative-bg px-3 py-2.5">
                          <p className="truncate text-sm text-ink">Delete “{chat.title}”?</p>
                          <p className="mt-0.5 text-[13px] text-muted">This can’t be undone.</p>
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onDelete(chat.id);
                                setConfirmId(null);
                              }}
                              className="inline-flex h-9 items-center rounded-full bg-negative px-3 text-[13px] font-medium text-ground transition-transform active:translate-y-px lg:h-8"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium text-ink transition-colors hover:bg-raised lg:h-8"
                            >
                              Cancel
                            </button>
                          </div>
                        </li>
                      );
                    }

                    if (editingId === chat.id) {
                      return (
                        <li key={chat.id} className="flex items-center gap-1 rounded-xl bg-raised px-2 py-1.5">
                          <input
                            ref={editRef}
                            value={draft}
                            aria-label="Chat name"
                            maxLength={60}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename();
                              if (e.key === "Escape") {
                                e.stopPropagation();
                                setEditingId(null);
                              }
                            }}
                            onBlur={commitRename}
                            className="h-9 min-w-0 flex-1 rounded-lg bg-ground px-2 text-sm text-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-ink lg:h-8"
                          />
                          <button
                            type="button"
                            aria-label="Save name"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={commitRename}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink hover:bg-control lg:h-8 lg:w-8"
                          >
                            <Check className="h-4 w-4" strokeWidth={1.5} />
                          </button>
                        </li>
                      );
                    }

                    return (
                      <li
                        key={chat.id}
                        className={`group relative flex items-center rounded-xl transition-colors ${
                          active ? "bg-raised" : "hover:bg-raised/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onOpen(chat.id)}
                          aria-current={active ? "true" : undefined}
                          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 text-left"
                        >
                          <span
                            className={`w-full truncate font-jp text-sm ${active ? "text-ink" : "text-muted group-hover:text-ink"}`}
                          >
                            {chat.title}
                          </span>
                          <span className="w-full truncate text-[13px] text-faint tabular-nums">
                            {topicLabel(chat)} · {formatChatTime(chat.updatedAt)}
                          </span>
                        </button>
                        <div
                          className={`flex shrink-0 items-center pr-1 ${
                            active
                              ? ""
                              : "lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                          }`}
                        >
                          <button
                            type="button"
                            aria-label={`Rename “${chat.title}”`}
                            onClick={() => {
                              setDraft(chat.title);
                              setEditingId(chat.id);
                            }}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-faint transition-colors hover:bg-control hover:text-ink lg:h-8 lg:w-8"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete “${chat.title}”`}
                            onClick={() => setConfirmId(chat.id)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-faint transition-colors hover:bg-control hover:text-negative lg:h-8 lg:w-8"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </nav>
      </aside>
    </>
  );
}

/** Top-bar button that shows or hides the history (sidebar on desktop, drawer below 1024px). */
export function HistoryButton({ onClick, open }: { onClick: () => void; open: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls="chotto-history"
      aria-label={open ? "Hide chat history" : "Show chat history"}
      title="Chat history"
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink sm:h-9 sm:w-9"
    >
      <PanelLeft className="h-4 w-4" strokeWidth={1.5} />
    </button>
  );
}
