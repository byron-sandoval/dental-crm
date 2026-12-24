export function PageSpinner({ label }: { label: string }) {
  return (
    <div role="status" className="grid min-h-dvh place-items-center text-brand">
      <span
        aria-hidden="true"
        className="size-9 rounded-full border-4 border-brand/20 border-t-brand motion-safe:animate-spin"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
