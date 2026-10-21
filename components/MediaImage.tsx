"use client";

import Image, { type ImageProps } from "next/image";
import { ImageOff } from "lucide-react";
import { useEffect, useState } from "react";

type MediaImageProps = Omit<ImageProps, "src" | "onError"> & {
  src: string;
  fallbackClassName?: string;
};

export function MediaUnavailable({
  label,
  className = "absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-400",
}: {
  label: string;
  className?: string;
}) {
  return (
    <span role="img" aria-label={label} className={className}>
      <ImageOff className="h-7 w-7" aria-hidden="true" />
    </span>
  );
}

export default function MediaImage({
  src,
  alt,
  fallbackClassName,
  ...props
}: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (failed) {
    return (
      <MediaUnavailable
        label={alt || "Media unavailable"}
        className={fallbackClassName}
      />
    );
  }

  return <Image {...props} src={src} alt={alt} onError={() => setFailed(true)} />;
}
