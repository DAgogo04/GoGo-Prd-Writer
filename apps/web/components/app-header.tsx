"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/history", label: "历史 PRD" },
  { href: "/templates", label: "模板" },
  { href: "/settings", label: "设置" },
];

export function AppHeader() {
  const pathname = usePathname();
  return (
    <header className="app-header">
      <Link className="brand" href="/">PRD Writer</Link>
      <nav className="header-nav" aria-label="主导航">
        {links.map((link) => (
          <Link className={pathname === link.href ? "header-link active" : "header-link"} href={link.href} key={link.href}>
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
