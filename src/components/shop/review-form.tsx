"use client";

import { StarIcon } from "lucide-react";
import { useActionState, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  submitCommentAction,
  type CommentFormState,
} from "@/lib/actions/comments";
import { cn } from "@/lib/utils";
import type { DiscussionSettings } from "@/lib/wp/types";
import { TurnstileField } from "@/components/security/turnstile-field";

/**
 * Форма отзыва о товаре — аналог формы во вкладке «Отзывы» WooCommerce (comment_form + звёзды).
 * Отзыв в WP — это комментарий типа review к товару, поэтому отправляем тем же Server Action,
 * что и комментарии; плагин dk-headless передаёт оценку WooCommerce ($_POST['rating']).
 *
 * Product review form — like the form in WooCommerce's "Reviews" tab (comment_form + stars).
 * In WP a review is a comment of type review on a product, so we submit it with the same Server Action
 * as comments; the dk-headless plugin passes the rating to WooCommerce ($_POST['rating']).
 */
export function ReviewForm({
  productId,
  settings,
}: {
  productId: number;
  settings: DiscussionSettings;
}) {
  // useActionState — состояние формы + action для <form action>; pending — пока идёт отправка.
  // Похоже на обработку $_POST в PHP, но результат возвращается прямо в компонент.
  // useActionState — form state + an action for <form action>; pending is true while submitting.
  // Similar to handling $_POST in PHP, but the result comes straight back into the component.
  const [state, action, pending] = useActionState<CommentFormState, FormData>(
    submitCommentAction,
    {
      status: "idle",
    },
  );
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const id = useId();
  const required = settings.requireNameEmail;
  const values = state.status === "error" ? state.values : undefined;

  if (state.status === "success") {
    return (
      <p role="status" className="rounded-xl border p-4 text-sm">
        {state.approved
          ? "Thank you! Your review has been published."
          : "Thank you! Your review is awaiting approval."}
      </p>
    );
  }

  return (
    <form
      action={action}
      className="grid max-w-2xl gap-4 rounded-xl border p-4 sm:p-6"
    >
      <h3 className="text-lg font-semibold">Add a review</h3>
      <input type="hidden" name="postId" value={productId} />
      {/* Honeypot от ботов — как в форме комментариев. */}
      {/* Honeypot against bots — same as in the comment form. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="hidden"
      />

      {settings.reviewRatingEnabled && (
        // Звёзды — это радиокнопки (доступно с клавиатуры: стрелки ← →), просто нарисованные звёздами.
        // The stars are radio buttons (keyboard-accessible: ← → arrows), just drawn as stars.
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">
            Your rating{settings.reviewRatingRequired && " *"}
          </legend>
          <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                className="cursor-pointer"
                onMouseEnter={() => setHover(n)}
              >
                <input
                  type="radio"
                  name="rating"
                  value={n}
                  required={settings.reviewRatingRequired}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                  className="peer sr-only"
                />
                <span className="sr-only">{n} of 5</span>
                <StarIcon
                  aria-hidden
                  className={cn(
                    "size-7 transition-colors peer-focus-visible:rounded-sm peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                    n <= (hover || rating)
                      ? "fill-amber-500 text-amber-500"
                      : "text-muted-foreground/40",
                  )}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-2">
        <Label htmlFor={`${id}-review`}>Your review *</Label>
        <Textarea
          id={`${id}-review`}
          name="comment"
          required
          rows={4}
          defaultValue={values?.content}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-author`}>Name{required && " *"}</Label>
          <Input
            id={`${id}-author`}
            name="author"
            required={required}
            autoComplete="name"
            defaultValue={values?.author}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-email`}>Email{required && " *"}</Label>
          <Input
            id={`${id}-email`}
            name="email"
            type="email"
            required={required}
            autoComplete="email"
            defaultValue={values?.email}
          />
        </div>
      </div>

      <div aria-live="polite" className="text-sm">
        {state.status === "error" && (
          <p className="text-destructive">{state.message}</p>
        )}
      </div>
      <TurnstileField resetKey={state} />
      <Button
        type="submit"
        variant="cta"
        disabled={pending}
        className="justify-self-start"
      >
        {pending ? "Submitting…" : "Submit"}
      </Button>
    </form>
  );
}
