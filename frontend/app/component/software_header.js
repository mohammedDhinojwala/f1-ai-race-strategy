
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV_LINKS = [
  { label: "HOME", href: "/" },
  { label: "LIVE", href: "/live" },
  { label: "REPLAY", href: "/replay" },
];

export default function SoftwareHeader({ right }) {
  const pathname = usePathname();
  const router = useRouter();

  const isDashboard = pathname === "/race";

  return (
    <header className="z-50 flex h-12 w-full shrink-0 items-center gap-6 border-b border-[#292929] bg-[#111] px-5">

      <Link href="/" className="text-xl font-black tracking-wider text-red-500">
        SOFTWARE
      </Link>

      <span className="rounded bg-red-500/20 px-2 py-1 text-[9px] font-bold text-red-500">
        BETA
      </span>

      <nav className="flex items-center gap-6">
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`text-xs ${
              pathname === link.href
                ? "text-red-500"
                : "text-gray-400 hover:text-white"
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {isDashboard && (
        <div className="ml-auto flex items-center gap-3">
          {right}
        </div>
      )}

    </header>
  );
}
