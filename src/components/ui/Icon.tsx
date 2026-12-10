// A small stroke icon set drawn for Yieldpoint (1.6px strokes on a 20px grid).
const PATHS: Record<string, React.ReactNode> = {
  overview: (
    <>
      <rect x="3" y="3" width="6" height="6" rx="1.5" />
      <rect x="11" y="3" width="6" height="6" rx="1.5" />
      <rect x="3" y="11" width="6" height="6" rx="1.5" />
      <rect x="11" y="11" width="6" height="6" rx="1.5" />
    </>
  ),
  plus: <path d="M10 4v12M4 10h12" />,
  pulse: <path d="M2.5 10h3.5l2-5 4 10 2-5h3.5" />,
  suite: (
    <>
      <path d="M4 4.5h12M4 10h12M4 15.5h7" />
    </>
  ),
  run: <path d="M6.5 4.5v11l9-5.5z" />,
  github: (
    <path d="M10 2.5a7.5 7.5 0 0 0-2.37 14.62c.37.07.5-.16.5-.36v-1.3c-2.08.45-2.52-.9-2.52-.9-.34-.87-.83-1.1-.83-1.1-.68-.46.05-.45.05-.45.75.05 1.15.77 1.15.77.67 1.15 1.75.82 2.18.62.07-.48.26-.82.48-1-1.66-.19-3.41-.83-3.41-3.7 0-.82.29-1.49.77-2.01-.08-.19-.33-.95.07-1.98 0 0 .63-.2 2.06.77a7.1 7.1 0 0 1 3.75 0c1.43-.97 2.06-.77 2.06-.77.4 1.03.15 1.79.07 1.98.48.52.77 1.19.77 2.01 0 2.88-1.75 3.51-3.42 3.7.27.23.51.68.51 1.38v2.04c0 .2.13.44.51.36A7.5 7.5 0 0 0 10 2.5Z" />
  ),
  menu: <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />,
  close: <path d="M5 5l10 10M15 5L5 15" />,
  check: <path d="M4.5 10.5l3.5 3.5 7.5-8" />,
  copy: (
    <>
      <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
      <path d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5h-6A1.5 1.5 0 0 0 4 5v6a1.5 1.5 0 0 0 1.5 1.5H7" />
    </>
  ),
  refresh: <path d="M15.5 8A6 6 0 0 0 4.6 6.5M4.5 12a6 6 0 0 0 10.9 1.5M15.5 3.5V8H11M4.5 16.5V12H9" />,
  trash: <path d="M4 6h12M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6" />,
  search: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="M13 13l3.5 3.5" />
    </>
  ),
  shield: <path d="M10 2.8 4 5v4.6c0 3.6 2.5 6.4 6 7.6 3.5-1.2 6-4 6-7.6V5z" />,
  crack: <path d="M9 2.5l2.5 5-3 3 3.5 7" />,
  scale: <path d="M10 3v14M5 17h10M3.5 7.5 6 12.5H1zM16.5 7.5 19 12.5h-5zM3.5 7.5h13" />,
  plug: <path d="M7 3v4M13 3v4M5 7h10v3a5 5 0 0 1-10 0zM10 15v2.5" />,
  doc: (
    <>
      <path d="M5 2.8h6.5L15 6.3v10.9H5z" />
      <path d="M11.5 2.8v3.5H15M7.5 10h5M7.5 13h5" />
    </>
  ),
  wrench: <path d="M12.5 3.2a4 4 0 0 0-4.9 5.3L3 13.1 4.9 15l4.6-4.6a4 4 0 0 0 5.3-4.9l-2.3 2.3-1.9-.4-.4-1.9z" />,
  info: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9v4.5M10 6.5v.01" />
    </>
  ),
  external: <path d="M8 4H4.5v11.5H16V12M11 3.5h5.5V9M16.5 3.5 9 11" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className = "", stroke = 1.6 }: { name: IconName; size?: number; className?: string; stroke?: number }) {
  const filled = name === "github";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`flex-none ${className}`}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
