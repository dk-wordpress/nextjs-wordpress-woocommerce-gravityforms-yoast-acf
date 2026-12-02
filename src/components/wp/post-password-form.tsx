"use client";

import { LockIcon } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unlockPostAction, type PostPasswordState } from "@/lib/actions/post-password";
import { TurnstileField } from "@/components/security/turnstile-field";

/**
 * Форма пароля — как get_the_password_form(). bind() «зашивает» id и путь записи в Server Action.
 *
 * The password form — like get_the_password_form(). bind() bakes the post id and path into the Server Action.
 */
export function PostPasswordForm({ postId, path }: { postId: number; path: string }) {
  const [state, action, pending] = useActionState<PostPasswordState, FormData>(
    unlockPostAction.bind(null, postId, path),
    { error: null },
  );

  return (
    <form action={action} className="grid max-w-md gap-3 rounded-xl border p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LockIcon className="size-4" aria-hidden />
        This content is password protected. To view it please enter your password below:
      </p>
      <Label htmlFor={`post-password-${postId}`}>Password</Label>
      <TurnstileField resetKey={state} />
      <div className="flex gap-2">
        <Input id={`post-password-${postId}`} name="post_password" type="password" autoComplete="current-password" required />
        <Button type="submit" variant="cta" disabled={pending}>
          Enter
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
