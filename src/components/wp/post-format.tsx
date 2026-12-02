import {
  AudioLinesIcon,
  FileTextIcon,
  ImageIcon,
  ImagesIcon,
  Link2Icon,
  MessageCircleIcon,
  MessagesSquareIcon,
  QuoteIcon,
  StickyNoteIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { PostFormat } from "@/lib/wp";

/**
 * Подпись и иконка формата — как get_post_format_string(). Record — TS требует все форматы.
 *
 * Format label and icon — like get_post_format_string(). Record — TS requires every format.
 */
export const FORMAT_META: Record<PostFormat, { label: string; icon: LucideIcon }> = {
  standard: { label: "Standard", icon: FileTextIcon },
  aside: { label: "Aside", icon: StickyNoteIcon },
  chat: { label: "Chat", icon: MessagesSquareIcon },
  gallery: { label: "Gallery", icon: ImagesIcon },
  link: { label: "Link", icon: Link2Icon },
  image: { label: "Image", icon: ImageIcon },
  quote: { label: "Quote", icon: QuoteIcon },
  status: { label: "Status", icon: MessageCircleIcon },
  video: { label: "Video", icon: VideoIcon },
  audio: { label: "Audio", icon: AudioLinesIcon },
};

/**
 * Плашка формата. У standard не выводится — как в темах WP.
 *
 * Format badge. Not shown for standard — just like in WP themes.
 */
export function FormatBadge({ format, className }: { format: PostFormat; className?: string }) {
  if (format === "standard") return null;
  const { label, icon: Icon } = FORMAT_META[format];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border bg-background/80 px-2 py-0.5 text-xs font-medium text-foreground backdrop-blur",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}

/**
 * Домен ссылки для формата link: "https://make.wordpress.org/themes" → "make.wordpress.org".
 *
 * Link domain for the link format: "https://make.wordpress.org/themes" → "make.wordpress.org".
 */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
