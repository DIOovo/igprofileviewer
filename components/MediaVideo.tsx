"use client";

import { useEffect, useState } from "react";
import { MediaUnavailable } from "./MediaImage";

export function optimizedPosterUrl(src: string | null | undefined): string | undefined {
  return src
    ? `/_next/image?url=${encodeURIComponent(src)}&w=640&q=75`
    : undefined;
}

export default function MediaVideo({
  src,
  poster,
  label,
  className,
  fallbackClassName,
}: {
  src: string;
  poster?: string | null;
  label: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (failed) {
    return <MediaUnavailable label={label} className={fallbackClassName} />;
  }

  return (
    <video
      src={src}
      poster={optimizedPosterUrl(poster)}
      controls
      controlsList="nodownload"
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
      className={className}
      aria-label={label}
    />
  );
}
