"use client";

import { createContext, use, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { CommentFormState } from "@/lib/actions/comments";
import type { DiscussionSettings } from "@/lib/wp/types";

/**
 * Состояние обсуждения на клиенте: кому отвечаем, черновик формы, результат отправки.
 * В WP это делает comment-reply.js: переносит форму под комментарий и пишет comment_parent.
 *
 * Почему черновик здесь, а не в самой форме: форма «переезжает» между слотами
 * (под комментарий и обратно вниз). Для React это размонтирование + монтирование заново,
 * и всё локальное состояние формы теряется. Поднимаем его выше — в общий контекст
 * («lifting state up»), тогда форма может переезжать без потери набранного текста.
 *
 * Context — способ передать значение глубоко вниз, не прокидывая пропсы через каждый уровень.
 * Список комментариев — серверные компоненты; клиентские здесь только кнопки и слоты формы.
 *
 * Client-side discussion state: who we're replying to, the form draft, the submit result.
 * In WP this is comment-reply.js: it moves the form under a comment and sets comment_parent.
 *
 * Why the draft lives here and not in the form: the form "moves" between slots
 * (under a comment and back to the bottom). For React that's an unmount + a fresh mount,
 * and all local form state is lost. We lift it up into a shared context
 * ("lifting state up"), so the form can move without losing typed text.
 *
 * Context is a way to pass a value deep down without threading props through every level.
 * The comment list is Server Components; only the buttons and form slots here are client ones.
 */
interface ReplyTarget {
  id: number;
  author: string;
}

export interface CommentDraft {
  author?: string;
  email?: string;
  url?: string;
  content: string;
  /**
   * Галочка «Сохранить имя…»; undefined — не трогали.
   *
   * The "Save my name…" checkbox; undefined — untouched.
   */
  remember?: boolean;
}

interface ReplyContextValue {
  postId: number;
  settings: DiscussionSettings;
  replyTo: ReplyTarget | null;
  setReplyTo: (target: ReplyTarget | null) => void;
  draft: CommentDraft;
  setDraft: (update: (draft: CommentDraft) => CommentDraft) => void;
  /**
   * Последний результат отправки — переживает переезд формы.
   *
   * Last submit result — survives the form moving.
   */
  notice: CommentFormState;
  setNotice: (notice: CommentFormState) => void;
}

const ReplyContext = createContext<ReplyContextValue | null>(null);

export function ReplyProvider({
  postId,
  settings,
  children,
}: {
  postId: number;
  settings: DiscussionSettings;
  children: ReactNode;
}) {
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [draft, setDraft] = useState<CommentDraft>({ content: "" });
  const [notice, setNotice] = useState<CommentFormState>({ status: "idle" });
  return (
    <ReplyContext
      value={{ postId, settings, replyTo, setReplyTo, draft, setDraft, notice, setNotice }}
    >
      {children}
    </ReplyContext>
  );
}

/**
 * use(Context) — в React 19 то же, что useContext, но можно вызывать и в условиях.
 *
 * use(Context) — in React 19 the same as useContext, but it can also be called conditionally.
 */
export function useReply(): ReplyContextValue {
  const value = use(ReplyContext);
  if (!value) throw new Error("useReply() used outside <ReplyProvider>");
  return value;
}

export function ReplyButton({ id, author }: ReplyTarget) {
  const { replyTo, setReplyTo, setNotice } = useReply();
  // Форма уже под этим комментарием — кнопка не нужна (в WP она тоже прячется).
  // The form is already under this comment — no button needed (WP hides it too).
  if (replyTo?.id === id) return null;
  return (
    <Button
      variant="link"
      size="sm"
      className="h-auto px-0"
      onClick={() => {
        setNotice({ status: "idle" });
        setReplyTo({ id, author });
      }}
    >
      Reply
    </Button>
  );
}
