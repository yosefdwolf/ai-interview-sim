"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

/** Appears only when the next page takes a noticeable moment. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span className={`pending ${pending ? "on" : ""}`} aria-hidden="true" />;
}

export function Nav({ links }: { links: [string, string][] }) {
  const path = usePathname();
  return links.map(([href, label]) => (
    <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
      {label}
      <Pending />
    </Link>
  ));
}
