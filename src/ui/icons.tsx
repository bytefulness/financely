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

export function SettingsIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M20 7h-9M14 17H4M4 7h1M20 17h-1" />
      <circle cx="8" cy="7" r="3" />
      <circle cx="16" cy="17" r="3" />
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

function pathIcon(d: string | string[], defaultStroke = 1.8) {
  const paths = Array.isArray(d) ? d : [d];
  return function Icon(props: IconProps) {
    return (
      <Stroke strokeWidth={defaultStroke} {...props}>
        {paths.map((p) => (
          <path key={p} d={p} />
        ))}
      </Stroke>
    );
  };
}

export const ChevronLeftIcon = pathIcon("m15 18-6-6 6-6", 2);
export const ChevronDownIcon = pathIcon("m6 9 6 6 6-6", 2.2);
export const EyeIcon = pathIcon(["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"]);
export const EyeOffIcon = pathIcon("M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6");
export const TrashIcon = pathIcon("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3");
export const CopyIcon = pathIcon(["M11 9h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z", "M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"], 2);
export const ArrowUpIcon = pathIcon("M12 19V5M5 12l7-7 7 7", 1.9);
export const ArrowDownIcon = pathIcon("M12 5v14M5 12l7 7 7-7", 1.9);
export const TransferIcon = pathIcon("M4 8h14l-4-4M20 16H6l4 4", 1.9);
export const PencilIcon = pathIcon("M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4", 1.9);
export const BankIcon = pathIcon("M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M12 3 3 9h18z");
export const GoldIcon = pathIcon("M3 20h18M5 20l2-6h10l2 6M8.5 14l1.5-5h4l1.5 5");
export const CalendarIcon = pathIcon(["M4 6h16v14H4z", "M4 10h16M8 3v4M16 3v4"]);
export const DownloadIcon = pathIcon("M12 4v12M6 10l6 6 6-6M4 20h16", 1.9);
export const UploadIcon = pathIcon("M12 20V8M6 14l6-6 6 6M4 4h16", 1.9);
export const BackspaceIcon = pathIcon(["M21 5H8l-6 7 6 7h13z", "M12 9l6 6M18 9l-6 6"]);

export function GripIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[6, 12, 18].flatMap((y) => [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} />))}
    </svg>
  );
}
export const ShieldIcon = pathIcon("M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z");
export const TvIcon = pathIcon("M3 5h18v11H3zM8 20h8M12 16v4");
export const MountainIcon = pathIcon("M2 20h20M5 20l7-14 7 14M12 6V3");
export const SearchIcon = pathIcon(["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z", "M20 20l-4-4"], 2);
/** Banknot: nakit / cüzdan. */
export const CashIcon = pathIcon(["M3 6.5h18v11H3z", "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z", "M6.5 10v4M17.5 10v4"]);
export const FaceIdIcon = pathIcon(
  [
    "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2",
    "M9 9.5v1M15 9.5v1M12 9.5v3.5h-1",
    "M9.5 15.5a3.5 3.5 0 0 0 5 0",
  ],
  1.8,
);
export const FingerprintIcon = pathIcon(
  ["M6 6a8.5 8.5 0 0 1 12 0", "M8.5 9a5 5 0 0 1 7 0", "M9 13a3 3 0 0 1 6 0v1a8 8 0 0 1-1.2 4.2", "M12 13v1.5a11 11 0 0 1-2.5 6.5", "M9 16a10 10 0 0 1-1.6 3"],
  1.8,
);
export const LockIcon = pathIcon(["M6 11h12v9H6z", "M8.5 11V8a3.5 3.5 0 0 1 7 0v3"], 1.9);
export const TrendIcon = pathIcon(["M3 17l6-6 4 4 7-7", "M15 8h5v5"], 2);
