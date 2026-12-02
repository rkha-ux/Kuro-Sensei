"use client";

import type { FuriganaSegment } from "@/lib/types";

interface FuriganaTextProps {
  segments?: FuriganaSegment[];
  fallbackText: string;
  showFurigana: boolean;
  className?: string;
}

export function FuriganaText({
  segments,
  fallbackText,
  showFurigana,
  className = "",
}: FuriganaTextProps) {
  if (!segments || segments.length === 0) {
    return <span className={`font-jp ${className}`}>{fallbackText}</span>;
  }

  return (
    <span
      className={`font-jp ${showFurigana ? "leading-[2.15]" : "leading-relaxed"} ${className}`}
    >
      {segments.map((seg, idx) => {
        if (showFurigana && seg.reading && seg.reading.trim() && seg.reading !== seg.text) {
          return (
            <ruby key={`${idx}-${seg.text}`}>
              {seg.text}
              <rp>(</rp>
              <rt>{seg.reading}</rt>
              <rp>)</rp>
            </ruby>
          );
        }
        return <span key={`${idx}-${seg.text}`}>{seg.text}</span>;
      })}
    </span>
  );
}
