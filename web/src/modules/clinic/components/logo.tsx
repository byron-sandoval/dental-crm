"use client";
import { useState, useCallback } from "react";
import { Sparkles } from "lucide-react";
export function Logo({ url, file }: { url?: string | null; file?: File }) {
  const [failed, setFailed] = useState<string>();
  const preview = useCallback((node: HTMLImageElement | null) => {
    if (!file || !node) return;
    const src = URL.createObjectURL(file);
    node.src = src;
    return () => URL.revokeObjectURL(src);
  }, [file]);
  if (!file && (!url || url === failed || !/^https?:\/\//i.test(url)))
    return <Sparkles size={20} />;
  // Las clínicas pueden usar dominios externos o una vista previa local.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={file ? "local" : "remote"}
      ref={preview}
      src={file ? undefined : url ?? undefined}
      alt="Logotipo de la clínica"
      referrerPolicy="no-referrer"
      onError={() => setFailed(url ?? undefined)}
      className="size-full rounded-xl bg-white object-contain"
    />
  );
}
