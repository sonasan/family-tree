import React from "react";
import { ROLE_META, type Role } from "../../shared/types.js";

export function MandalaCrest({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="29" stroke="#D4942A" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
      <circle cx="32" cy="32" r="23" stroke="#F0B94B" strokeWidth="1.4" />
      <path
        d="M32 7 L37.5 23.5 L54 29 L37.5 34.5 L32 57 L26.5 34.5 L10 29 L26.5 23.5 Z"
        fill="url(#samajGold)"
        opacity="0.9"
      />
      <path
        d="M32 14 L36 26 L48 30 L36 34 L32 46 L28 34 L16 30 L28 26 Z"
        fill="#9E2A2B"
        opacity="0.85"
      />
      <circle cx="32" cy="30" r="4.2" fill="#FAF3E6" stroke="#D4942A" strokeWidth="1.4" />
      <defs>
        <linearGradient id="samajGold" x1="10" y1="7" x2="54" y2="57" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F5CE75" />
          <stop offset="1" stopColor="#C4811E" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function ToranDivider({ className = "w-full h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 20" fill="none" className={className} preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" y1="10" x2="170" y2="10" stroke="#D4942A" strokeOpacity="0.4" strokeWidth="1" />
      <line x1="230" y1="10" x2="400" y2="10" stroke="#D4942A" strokeOpacity="0.4" strokeWidth="1" />
      <path d="M180 10 L190 4 L200 10 L190 16 Z" fill="#9E2A2B" stroke="#D4942A" strokeWidth="1" />
      <path d="M200 10 L210 4 L220 10 L210 16 Z" fill="#D4942A" stroke="#F0B94B" strokeWidth="1" />
      <circle cx="200" cy="10" r="2.2" fill="#FAF3E6" />
    </svg>
  );
}

export function RoleBadge({ role, compact = false }: { role: Role; compact?: boolean }) {
  const meta = ROLE_META[role];
  const colorClasses: Record<Role, string> = {
    master: "bg-[#D4942A]/20 text-[#F5CE75] border-[#D4942A]/60",
    editor: "bg-[#1F6E6C]/25 text-[#7DE2DE] border-[#1F6E6C]/70",
    member: "bg-[#9E2A2B]/25 text-[#F6B4B5] border-[#9E2A2B]/70"
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${colorClasses[role]}`}
      title={meta.description}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.badgeColor }}
      />
      <span className="font-heritage tracking-wide">{meta.gujaratiTitle}</span>
      {!compact && (
        <span className="opacity-75 text-[11px] font-sans">· {meta.englishSubtitle}</span>
      )}
    </span>
  );
}
