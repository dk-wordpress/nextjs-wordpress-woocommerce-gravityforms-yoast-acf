import {
  AccountLayout,
  AuthScreen,
  Dashboard,
} from "@/components/account/account-layout";
import {
  AccountPage,
  accountMetadata,
} from "@/components/account/account-page";
import { getCustomer } from "@/lib/woo/account";

/**
 * /my-account — панель (dashboard.php) или вход/регистрация, если не вошёл.
 *
 * /my-account — dashboard (dashboard.php), or login/register when logged out.
 */
export const metadata = accountMetadata("My account");

// PageProps<"/маршрут"> — глобальный тип, который Next генерирует из структуры папок:
// params и searchParams в нём — Promise (Next 15+), их нужно await.
// PageProps<"/route"> is a global type Next generates from the folder structure:
// params and searchParams are Promises (Next 15+) and must be awaited.
export default function MyAccountPage(props: PageProps<"/my-account">) {
  return (
    <AccountPage>
      <Content searchParams={props.searchParams} />
    </AccountPage>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/my-account">["searchParams"];
}) {
  const sp = await searchParams;
  const customer = await getCustomer();
  if (!customer) {
    return (
      <AuthScreen
        // ?redirect_to=/checkout — после входа вернуть туда, откуда пришли (как redirect_to в wp-login.php).
        // ?redirect_to=/checkout — after login go back where the visitor came from (like redirect_to in wp-login.php).
        next={typeof sp.redirect_to === "string" && sp.redirect_to.startsWith("/") && !sp.redirect_to.startsWith("//") ? sp.redirect_to : undefined}
        notice={
          sp["password-reset"]
            ? "Your password has been reset successfully. Log in with your new password."
            : undefined
        }
      />
    );
  }
  return (
    <AccountLayout active="dashboard" title="Dashboard">
      <Dashboard customer={customer} />
    </AccountLayout>
  );
}
