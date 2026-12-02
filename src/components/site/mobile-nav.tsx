"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { MenuItem } from "@/lib/wp/types";

interface MobileNavProps {
  items: MenuItem[];
  siteTitle: string;
}

export function MobileNav({ items, siteTitle }: MobileNavProps) {
  // Состояние «открыто/закрыто» держим сами, чтобы закрывать шторку после клика по ссылке.
  // We keep the open/closed state ourselves so we can close the drawer after a link click.
  // useState — хук: значение живёт между перерисовками, а setOpen вызывает перерисовку.
  // useState is a hook: the value survives re-renders, and setOpen triggers a re-render.
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open menu" />}>
        <MenuIcon />
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>{siteTitle}</SheetTitle>
        </SheetHeader>
        <nav className="overflow-y-auto px-4 pb-6">
          <MobileList items={items} onNavigate={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}

function MobileList({
  items,
  onNavigate,
  depth = 0,
}: {
  items: MenuItem[];
  onNavigate: () => void;
  depth?: number;
}) {
  return (
    <ul className={depth === 0 ? "grid gap-1" : "ml-3 grid gap-1 border-l pl-3"}>
      {items.map((item) => (
        <li key={item.id}>
          {item.href === "#" ? (
            <span className="block py-1.5 text-sm font-medium text-muted-foreground">
              {item.label}
            </span>
          ) : item.external ? (
            <a
              href={item.href}
              target={item.target ?? "_blank"}
              rel="noopener noreferrer"
              className="block py-1.5 text-sm hover:underline"
            >
              {item.label}
            </a>
          ) : (
            <Link href={item.href} prefetch={true} onClick={onNavigate} className="block py-1.5 text-sm hover:underline">
              {item.label}
            </Link>
          )}
          {item.children.length > 0 && (
            <MobileList items={item.children} onNavigate={onNavigate} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}
