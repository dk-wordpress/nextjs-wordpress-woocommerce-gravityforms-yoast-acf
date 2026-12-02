"use client";

import { LoaderCircleIcon } from "lucide-react";
import { useActionState, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  saveAddressAction,
  saveDetailsAction,
  type AccountFormState,
} from "@/lib/actions/account";
import type { Address, AddressType, Customer } from "@/lib/woo/account";
import type { CheckoutSettings } from "@/lib/woo/checkout";

import { FormMessage } from "./auth-forms";

// Начальное состояние для useActionState — до первой отправки формы.
// Initial state for useActionState — before the form is first submitted.
const IDLE: AccountFormState = { status: "idle" };

function Field({
  label,
  required,
  ...props
}: { label: string } & React.ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>
        {label}
        {required ? (
          " *"
        ) : (
          <span className="font-normal text-muted-foreground">
            {" "}
            (optional)
          </span>
        )}
      </Label>
      <Input id={id} required={required} {...props} />
    </div>
  );
}

function Submit({
  pending,
  children,
}: {
  pending: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="submit"
      variant="cta"
      size="lg"
      className="justify-self-start"
      disabled={pending}
    >
      {pending && <LoaderCircleIcon className="animate-spin" />}
      {children}
    </Button>
  );
}

/**
 * «Данные аккаунта» (form-edit-account.php): имя, отображаемое имя, e-mail, смена пароля.
 *
 * "Account details" (form-edit-account.php): name, display name, e-mail, password change.
 */
export function DetailsForm({ customer }: { customer: Customer }) {
  // useActionState (React 19): связывает форму с Server Action и даёт
  // [последний результат, action для <form>, флаг «идёт отправка»].
  // Аналог в WP: admin-post.php-обработчик + редирект с notice, только без перезагрузки.
  // useActionState (React 19): wires the form to a Server Action and returns
  // [last result, action for <form>, "submitting" flag].
  // WP analogy: an admin-post.php handler + redirect with a notice, minus the page reload.
  const [state, action, pending] = useActionState(saveDetailsAction, IDLE);
  return (
    <form action={action} className="grid max-w-2xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First name"
          name="first_name"
          required
          defaultValue={customer.first_name}
          autoComplete="given-name"
        />
        <Field
          label="Last name"
          name="last_name"
          required
          defaultValue={customer.last_name}
          autoComplete="family-name"
        />
      </div>
      <Field
        label="Display name"
        name="display_name"
        required
        defaultValue={customer.display_name}
      />
      <p className="-mt-2 text-xs text-muted-foreground">
        This will be how your name will be displayed in the account section and in reviews.
      </p>
      <Field
        label="Email address"
        name="email"
        type="email"
        required
        defaultValue={customer.email}
        autoComplete="email"
      />

      <fieldset className="mt-2 grid gap-4 rounded-xl border p-4">
        <legend className="px-1 text-sm font-semibold">Password change</legend>
        <p className="-mt-1 text-xs text-muted-foreground">Leave blank to leave unchanged.</p>
        <Field
          label="Current password"
          name="password_current"
          type="password"
          autoComplete="current-password"
        />
        <Field
          label="New password"
          name="password_1"
          type="password"
          minLength={8}
          autoComplete="new-password"
        />
        <Field
          label="Confirm new password"
          name="password_2"
          type="password"
          minLength={8}
          autoComplete="new-password"
        />
      </fieldset>

      <FormMessage state={state} />
      <Submit pending={pending}>Save changes</Submit>
    </form>
  );
}

/**
 * Платёжный адрес / адрес доставки (form-edit-address.php).
 * Страны, регионы и обязательность полей — те же правила WooCommerce, что и при оформлении заказа.
 *
 * Billing / shipping address (form-edit-address.php).
 * Countries, states and required fields follow the same WooCommerce rules as checkout.
 */
export function AddressForm({
  type,
  address,
  settings,
}: {
  type: AddressType;
  address: Address;
  settings: CheckoutSettings;
}) {
  const [state, action, pending] = useActionState(
    // bind() заранее подставляет первый аргумент экшена (тип адреса) — FormData придёт следующим.
    // bind() pre-fills the action's first argument (address type) — FormData comes next.
    saveAddressAction.bind(null, type),
    IDLE,
  );
  // После ошибки показываем то, что ввёл пользователь: React 19 сбрасывает
  // неконтролируемые поля формы после action, и defaultValue вернёт их обратно.
  // After an error, show what the user typed: React 19 resets uncontrolled
  // form fields after an action, and defaultValue puts the values back.
  const values = (state.status === "error" && state.values) || address;
  const countries =
    type === "shipping" ? settings.shippingCountries : settings.countries;
  // Страна — контролируемый select (value + onChange): от неё зависят список регионов и правила.
  // Country is a controlled select (value + onChange): states list and rules depend on it.
  const [country, setCountry] = useState(
    values.country || settings.defaultCountry,
  );
  const states = settings.states[country];
  const rules = settings.locale[country];
  const stateRule = rules?.state ?? {
    required: true,
    hidden: false,
    label: "",
  };
  const postcodeRule = rules?.postcode ?? {
    required: true,
    hidden: false,
    label: "",
  };
  const id = useId();

  return (
    <form action={action} className="grid max-w-2xl gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First name"
          name="first_name"
          required
          defaultValue={values.first_name}
          autoComplete="given-name"
        />
        <Field
          label="Last name"
          name="last_name"
          required
          defaultValue={values.last_name}
          autoComplete="family-name"
        />
      </div>
      {settings.fields.company !== "hidden" && (
        <Field
          label="Company name"
          name="company"
          required={settings.fields.company === "required"}
          defaultValue={values.company}
          autoComplete="organization"
        />
      )}
      <div className="grid gap-2">
        <Label htmlFor={`${id}-country`}>Country / Region *</Label>
        <select
          id={`${id}-country`}
          name="country"
          required
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          autoComplete="country"
          className="h-9 rounded-md border bg-transparent px-3 text-sm dark:bg-input/30"
        >
          {Object.entries(countries).map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <Field
        label="Street address"
        name="address_1"
        required
        defaultValue={values.address_1}
        autoComplete="address-line1"
        placeholder="House number and street name"
      />
      {settings.fields.address_2 !== "hidden" && (
        <Field
          label="Apartment, suite, unit, etc."
          name="address_2"
          required={settings.fields.address_2 === "required"}
          defaultValue={values.address_2}
          autoComplete="address-line2"
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Town / City"
          name="city"
          required
          defaultValue={values.city}
          autoComplete="address-level2"
        />
        {!stateRule.hidden &&
          (states ? (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-state`}>
                State / County{stateRule.required && " *"}
              </Label>
              <select
                key={country}
                id={`${id}-state`}
                name="state"
                required={stateRule.required}
                defaultValue={values.state}
                className="h-9 rounded-md border bg-transparent px-3 text-sm dark:bg-input/30"
              >
                <option value="">Select an option…</option>
                {Object.entries(states).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <Field
              key={`state-${country}`}
              label="State / County"
              name="state"
              required={stateRule.required}
              defaultValue={values.state}
              autoComplete="address-level1"
            />
          ))}
        {!postcodeRule.hidden && (
          <Field
            label="Postcode / ZIP"
            name="postcode"
            required={postcodeRule.required}
            defaultValue={values.postcode}
            autoComplete="postal-code"
          />
        )}
        {settings.fields.phone !== "hidden" && (
          <Field
            label="Phone"
            name="phone"
            type="tel"
            required={
              type === "billing" && settings.fields.phone === "required"
            }
            defaultValue={values.phone}
            autoComplete="tel"
          />
        )}
      </div>
      {type === "billing" && (
        <Field
          label="Email address"
          name="email"
          type="email"
          required
          defaultValue={values.email}
          autoComplete="email"
        />
      )}
      <FormMessage state={state} />
      <Submit pending={pending}>Save address</Submit>
    </form>
  );
}
