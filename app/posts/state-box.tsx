import type { ReactNode } from "react";

const TONES = {
  empty: "border-[1.5px] border-dashed border-border",
  error: "border-2 border-accent-pink",
} as const;

type StateBoxProps = {
  tone: keyof typeof TONES;
  title: string;
  // The explanation under the title. Plain text: it renders inside a <p>, where a block
  // element would be invalid HTML.
  children: string;
  // The way out of the state, such as Retry.
  action: ReactNode;
};

// The box that takes the place of the list when there is nothing to show. An error is an
// alert, so screen readers announce it as soon as it appears.
export function StateBox({ tone, title, children, action }: StateBoxProps) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={`flex flex-col items-center gap-3 rounded-2xl bg-surface px-8 py-[72px] text-center ${TONES[tone]}`}
    >
      {tone === "error" && (
        <span className="rounded-full bg-accent-pink px-2.5 py-1 text-xs font-bold">Error</span>
      )}
      <h2 className="font-pixel text-[28px] font-bold">{title}</h2>
      <p className="max-w-[440px] text-base leading-normal text-muted">{children}</p>
      <div className="mt-2">{action}</div>
    </div>
  );
}
