import type { ReactNode, SVGProps } from "react";

/** `filled` yalnızca dolu varyantı olan ikonlarda anlamlıdır; diğerleri yok sayar. */
type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number; filled?: boolean };

function Stroke({ size = 20, strokeWidth = 1.8, filled: _filled, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function HomeIcon({ size = 20, filled = false, ...rest }: IconProps) {
  const d = "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z";
  return filled ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...rest}>
      <path d={d} />
    </svg>
  ) : (
    <Stroke size={size} {...rest}>
      <path d={d} />
    </Stroke>
  );
}

export function ChartIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </Stroke>
  );
}

export function WalletIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M20 7H5a2 2 0 0 1 0-4h13v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15V7" />
      <path d="M16 14h.01" />
    </Stroke>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Stroke strokeWidth={2.4} {...props}>
      <path d="M12 5v14M5 12h14" />
    </Stroke>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Stroke strokeWidth={2.2} {...props}>
      <path d="m9 18 6-6-6-6" />
    </Stroke>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Stroke strokeWidth={2} {...props}>
      <path d="M18 6 6 18M6 6l12 12" />
    </Stroke>
  );
}
