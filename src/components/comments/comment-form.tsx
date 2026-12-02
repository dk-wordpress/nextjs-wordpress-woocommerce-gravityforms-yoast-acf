"use client";

import { LoaderCircleIcon, MessageSquareIcon, SendIcon } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitCommentAction, type CommentFormState } from "@/lib/actions/comments";

import { useReply } from "./reply-context";
import { TurnstileField } from "@/components/security/turnstile-field";

/**
 * id="respond" — как у формы в WP (ссылки #respond продолжают работать).
 *
 * id="respond" — same as the WP form (#respond links keep working).
 */
const COMMENT_FORM_ID = "respond";

// ── «Запомнить меня» — замена cookie comment_author_* из WP ──────────
// Маленький внешний store над localStorage. useSyncExternalStore — штатный способ
// читать в React то, что живёт вне React: на сервере (и при гидрации) — null,
// в браузере — сохранённое значение, без useEffect и без ошибки гидрации.
// ── "Remember me" — replacement for WP's comment_author_* cookies ──────
// A tiny external store over localStorage. useSyncExternalStore is the standard way
// to read things living outside React: null on the server (and during hydration),
// the saved value in the browser — no useEffect and no hydration mismatch.
const STORAGE_KEY = "comment-author";
type Identity = { author: string; email: string; url: string };
const listeners = new Set<() => void>();

const identityStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /**
   * Строка, а не объект: снимок должен быть стабильным, иначе бесконечный ререндер.
   *
   * A string, not an object: the snapshot must be stable, otherwise you get an infinite re-render.
   */
  read(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null; // приватный режим / private mode
    }
  },
  write(identity: Identity | null) {
    try {
      if (identity) localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
    listeners.forEach((l) => l());
  },
};

/**
 * Место, где может стоять форма. Слот с parentId = 0 — внизу обсуждения,
 * остальные — под каждым комментарием. Форма рендерится только в «активном» слоте.
 *
 * A place where the form can live. The slot with parentId = 0 is at the bottom of the discussion,
 * the others are under each comment. The form renders only in the "active" slot.
 */
export function CommentFormSlot({ parentId }: { parentId: number }) {
  const { replyTo } = useReply();
  if ((replyTo?.id ?? 0) !== parentId) return null;
  return <CommentForm />;
}

/**
 * Форма комментария — аналог comment_form().
 * useActionState связывает форму с Server Action: даёт флаг pending.
 * Поля управляемые (value + onChange) и живут в контексте — форма может переезжать между слотами.
 * Без JS это обычный <form method="post"> внизу страницы — Next сам его обработает.
 *
 * Comment form — the counterpart of comment_form().
 * useActionState wires the form to a Server Action and provides the pending flag.
 * Fields are controlled (value + onChange) and live in context, so the form can move between slots.
 * Without JS it's a plain <form method="post"> at the bottom of the page — Next handles it itself.
 * Управляемые поля важны ещё и потому, что React 19 после action сбрасывает
 * неуправляемые поля формы — здесь же значения хранит наш state.
 *
 * Controlled fields matter also because React 19 resets uncontrolled form fields
 * after an action — here the values are kept in our own state.
 */
function CommentForm() {
  const { postId, settings, replyTo, setReplyTo, draft, setDraft, notice, setNotice } = useReply();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [, action, pending] = useActionState<CommentFormState, FormData>(
    async (prev, formData) => {
      const result = await submitCommentAction(prev, formData);
      setNotice(result);
      if (result.status === "success") {
        // Текст очищаем, имя/e-mail оставляем. Форма возвращается вниз.
        // Clear the text, keep name/e-mail. The form moves back to the bottom.
        setDraft((d) => ({ ...d, content: "" }));
        setReplyTo(null);
      }
      return result;
    },
    { status: "idle" },
  );

  const savedRaw = useSyncExternalStore(identityStore.subscribe, identityStore.read, () => null);
  const saved = savedRaw ? (JSON.parse(savedRaw) as Identity) : null;
  // Галочку не трогали — включена, если данные уже сохранены.
  // Checkbox untouched — it's on if the data is already saved.
  const remember = draft.remember ?? saved !== null;

  // Форма появилась под комментарием — показать её и поставить курсор в текст (как comment-reply.js).
  // The form appeared under a comment — scroll to it and focus the text (like comment-reply.js).
  useEffect(() => {
    if (!replyTo) return;
    textareaRef.current?.focus({ preventScroll: true });
    textareaRef.current?.closest("form")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [replyTo]);

  const id = useId();
  const required = settings.requireNameEmail;

  /**
   * Значение поля: введённое → сохранённое в браузере → пусто.
   *
   * Field value: typed → saved in the browser → empty.
   */
  const field = (name: keyof Identity) => draft[name] ?? saved?.[name] ?? "";
  const bind = (name: keyof Identity) => ({
    name,
    value: field(name),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setDraft((d) => ({ ...d, [name]: e.target.value })),
  });

  return (
    <form
      id={COMMENT_FORM_ID}
      action={action}
      // Запоминаем автора при отправке. Опция согласия выключена — запоминаем всегда (как WP).
      // Remember the author on submit. If the opt-in option is off, always remember (like WP).
      onSubmit={() => {
        identityStore.write(
          remember || !settings.cookiesOptIn
            ? { author: field("author").trim(), email: field("email").trim(), url: field("url").trim() }
            : null,
        );
      }}
      // Ширина как у колонки чтения (max-w-2xl), полоска-градиент сверху — визуальный акцент формы.
      // Reading-column width (max-w-2xl), a gradient strip on top — a visual accent for the form.
      className="relative grid w-full max-w-2xl gap-5 overflow-hidden rounded-2xl border bg-card p-5 shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-gradient-to-r before:from-primary before:via-fuchsia-500 before:to-sky-500 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-lg font-semibold">
          <MessageSquareIcon className="size-5 text-primary" aria-hidden />
          {replyTo ? `Reply to ${replyTo.author}` : "Leave a Reply"}
        </h3>
        {replyTo && (
          <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => {
              setReplyTo(null);
              setNotice({ status: "idle" });
            }}>
            Cancel reply
          </Button>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        Your email address will not be published.
        {required && " Required fields are marked *"}
      </p>

      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="parentId" value={replyTo?.id ?? 0} />
      {/* Honeypot: скрыт от людей (и от скринридеров), боты его заполняют. */}
      {/* Honeypot: hidden from people (and screen readers), bots fill it in. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

      <div className="grid gap-2">
        <Label htmlFor={`${id}-comment`}>Comment *</Label>
        <Textarea
          ref={textareaRef}
          id={`${id}-comment`}
          name="comment"
          required
          rows={5}
          maxLength={65525}
          placeholder="Share your thoughts…"
          className="min-h-32 resize-y"
          value={draft.content}
          onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-author`}>Name{required && " *"}</Label>
          <Input id={`${id}-author`} {...bind("author")} required={required} maxLength={245} autoComplete="name" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-email`}>Email{required && " *"}</Label>
          <Input id={`${id}-email`} {...bind("email")} type="email" required={required} maxLength={100} autoComplete="email" />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor={`${id}-url`}>
            Website <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input id={`${id}-url`} {...bind("url")} type="url" maxLength={200} autoComplete="url" />
        </div>
      </div>

      {/* «Показывать галочку согласия на cookies» (show_comments_cookies_opt_in). Выключено — запоминаем всегда, как WP. */}
      {/* "Show comments cookies opt-in checkbox" (show_comments_cookies_opt_in). When off, always remember, like WP. */}
      {settings.cookiesOptIn && (
        <div className="flex items-start gap-2">
          <Checkbox id={`${id}-remember`} checked={remember} onCheckedChange={(checked) => setDraft((d) => ({ ...d, remember: checked }))} />
          <Label htmlFor={`${id}-remember`} className="font-normal leading-snug">
            Save my name, email, and website in this browser for the next time I comment.
          </Label>
        </div>
      )}

      {/* aria-live — скринридер прочитает сообщение, когда оно появится. */}
      {/* aria-live — the screen reader will read the message when it appears. */}
      <div aria-live="polite" className="text-sm">
        {notice.status === "error" && <p className="text-destructive">{notice.message}</p>}
        {notice.status === "success" &&
          (notice.approved ? (
            <p className="text-emerald-600 dark:text-emerald-400">Your comment has been posted.</p>
          ) : (
            <p className="text-amber-600 dark:text-amber-400">Thank you! Your comment is awaiting moderation.</p>
          ))}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <TurnstileField resetKey={notice} />
        <Button type="submit" variant="cta" size="lg" disabled={pending} className="ml-auto">
          {pending ? <LoaderCircleIcon className="animate-spin" aria-hidden /> : <SendIcon aria-hidden />}
          {pending ? "Posting…" : "Post Comment"}
        </Button>
      </div>
    </form>
  );
}
