"use client";

import { ChevronDownIcon, GaugeIcon, PencilIcon, PlusIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Админ-бар как в WordPress — для редакторов и выше, пришедших на сайт из wp-admin («Перейти на сайт»).
 * «Консоль», «+ Добавить», «Редактировать …» для текущей страницы, профиль и выход.
 * Данные — с /api/admin-bar (проверка подписанного токена на сервере). Обычные посетители не делают
 * даже запроса: сначала смотрим флаг-cookie wp_staff_ui. Бар клиентский, чтобы страницы оставались
 * статическими (cookie на сервере сделали бы каждую страницу динамической).
 *
 * A WordPress-like admin bar — for editors and up who came to the site from wp-admin ("Visit Site").
 * "Dashboard", "+ New", "Edit …" for the current page, profile and log out.
 * Data comes from /api/admin-bar (the signed token is checked on the server). Regular visitors don't even
 * make a request: we check the wp_staff_ui flag cookie first. The bar is client-side so pages stay
 * static (reading cookies on the server would make every page dynamic).
 */
interface BarData {
  name: string;
  avatar: string;
  edit: { label: string; url: string } | null;
  dashboard: string;
  profile: string;
  logout: string;
  hide: string;
  new: { label: string; url: string }[];
}

const hasStaffFlag = () => typeof document !== "undefined" && /(?:^|; )wp_staff_ui=1/.test(document.cookie);

export function AdminBar() {
  const pathname = usePathname();
  const [data, setData] = useState<BarData | null>(null);

  useEffect(() => {
    if (!hasStaffFlag()) return;
    const controller = new AbortController();
    fetch(`/api/admin-bar?path=${encodeURIComponent(pathname)}`, { signal: controller.signal, cache: "no-store" })
      .then((r) => (r.status === 200 ? (r.json() as Promise<BarData>) : null))
      .then(setData)
      .catch(() => {});
    return () => controller.abort();
  }, [pathname]);

  // Бар есть — сдвигаем страницу вниз (как html { margin-top: 32px } в WP). / Bar shown — push the page down (like WP).
  useEffect(() => {
    document.documentElement.classList.toggle("has-admin-bar", data !== null);
  }, [data]);

  if (!data) return null;

  const link = "flex h-full items-center gap-1.5 px-2.5 hover:bg-[#2c3338] hover:text-[#72aee6] focus-visible:bg-[#2c3338] focus-visible:outline-none";
  return (
    <nav
      aria-label="Toolbar"
      className="fixed inset-x-0 top-0 z-[60] flex h-8 items-stretch justify-between bg-[#1d2327] text-[13px] text-[#f0f0f1]"
    >
      <div className="flex items-stretch">
        <a href={data.dashboard} className={link} title="Dashboard">
          <GaugeIcon className="size-4" aria-hidden />
          <span className="hidden sm:inline">Dashboard</span>
        </a>
        {data.new.length > 0 && (
          <details className="group relative">
            <summary className={`${link} cursor-pointer list-none`}>
              <PlusIcon className="size-4" aria-hidden />
              <span className="hidden sm:inline">New</span>
            </summary>
            <ul className="absolute left-0 top-8 min-w-40 bg-[#2c3338] py-1 shadow-lg">
              {data.new.map((n) => (
                <li key={n.url}>
                  <a href={n.url} className="block px-3 py-1.5 hover:text-[#72aee6]">
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        {data.edit && (
          <a href={data.edit.url} className={link}>
            <PencilIcon className="size-4" aria-hidden />
            <span>{data.edit.label}</span>
          </a>
        )}
      </div>
      <details className="group relative">
        <summary className={`${link} cursor-pointer list-none`}>
          <span className="hidden sm:inline">Howdy, {data.name}</span>
          {data.avatar && (
            // Аватар с Gravatar/WP — внешний URL, next/image для 16px не нужен. / External avatar; next/image isn't worth it for 16px.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.avatar} alt="" width={18} height={18} className="size-[18px] rounded-sm" />
          )}
          <ChevronDownIcon className="size-3 sm:hidden" aria-hidden />
        </summary>
        <ul className="absolute right-0 top-8 min-w-48 bg-[#2c3338] py-1 shadow-lg">
          <li>
            <a href={data.profile} className="block px-3 py-1.5 hover:text-[#72aee6]">
              Edit Profile
            </a>
          </li>
          <li>
            <a href={data.hide} className="block px-3 py-1.5 hover:text-[#72aee6]">
              Hide toolbar
            </a>
          </li>
          <li>
            <a href={data.logout} className="block px-3 py-1.5 hover:text-[#72aee6]">
              Log Out
            </a>
          </li>
        </ul>
      </details>
    </nav>
  );
}
