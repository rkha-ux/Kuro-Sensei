import { BookOpenText, MessageCircle } from "lucide-react";

/* Switch between the tutor's two modes. Same pill track as the reading toggles: the current one is the brighter pill. */
export function AppNav({ current }: { current: "talk" | "read" }) {
  const item = (on: boolean) =>
    `inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors sm:h-8 ${
      on ? "bg-raised text-ink" : "text-faint hover:text-ink"
    }`;
  return (
    <nav aria-label="Practice mode" className="flex items-center gap-1 rounded-full bg-surface p-1">
      <a href="/app" aria-current={current === "talk" ? "page" : undefined} className={item(current === "talk")}>
        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
        Talk
      </a>
      <a href="/app/read" aria-current={current === "read" ? "page" : undefined} className={item(current === "read")}>
        <BookOpenText className="h-3.5 w-3.5" strokeWidth={1.5} />
        Read
      </a>
    </nav>
  );
}
