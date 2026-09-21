"use client";

import { useEffect, useState } from "react";
import { UserCircle } from "lucide-react";
import Image from "next/image";

interface ProfileAvatarProps {
  username: string;
  url: string | null;
}

function canOptimizeAvatar(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (/^scontent-[^.]+\.cdninstagram\.com$/.test(parsed.hostname) ||
        parsed.hostname === "scontent.cdninstagram.com") &&
      parsed.pathname.startsWith("/v/")
    );
  } catch {
    return false;
  }
}

export default function ProfileAvatar({ username, url }: ProfileAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [url]);

  if (!url || failed) {
    return (
      <div
        className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400 ring-2 ring-slate-100"
        aria-label={`${username} avatar unavailable`}
      >
        <UserCircle className="h-16 w-16" aria-hidden="true" />
      </div>
    );
  }

  if (canOptimizeAvatar(url)) {
    return (
      <Image
        src={url}
        alt={`${username} avatar`}
        width={96}
        height={96}
        onError={() => setFailed(true)}
        className="h-24 w-24 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`${username} avatar`}
      width={96}
      height={96}
      onError={() => setFailed(true)}
      className="h-24 w-24 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
    />
  );
}
