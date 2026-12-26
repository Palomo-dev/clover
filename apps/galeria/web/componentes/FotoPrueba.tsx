import { useId } from "react";

/**
 * Escena dibujada que hace de foto: pared clara, haz de luz, piso oscuro y la silueta de una moto.
 * Tiene zonas casi blancas y casi negras a propósito, para probar textos y vidrio en los dos extremos.
 */
export function FotoPrueba({ className, alt }: { className?: string; alt?: string }) {
  const id = useId();
  return (
    <svg
      className={className}
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
      role={alt ? "img" : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F4EFE6" />
          <stop offset=".45" stopColor="#B7A892" />
          <stop offset="1" stopColor="#4A4238" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6B6156" />
          <stop offset="1" stopColor="#15130F" />
        </linearGradient>
      </defs>
      <rect width="390" height="844" fill={`url(#${id}p)`} />
      <path d="M0 0h210L60 560H0z" fill="#FFFDF7" opacity=".55" />
      <path d="M250 0h50L170 560h-60z" fill="#FFF8E8" opacity=".5" />
      <rect y="560" width="390" height="284" fill={`url(#${id}s)`} />
      <ellipse cx="200" cy="602" rx="170" ry="16" fill="#000" opacity=".45" />
      <g fill="none" stroke="#16181A" strokeWidth="17">
        <circle cx="104" cy="540" r="50" />
        <circle cx="300" cy="540" r="50" />
      </g>
      <g fill="#8A9094">
        <circle cx="104" cy="540" r="17" />
        <circle cx="300" cy="540" r="17" />
      </g>
      <path d="M104 540l54-62 70 6 40-68 32 124-34-60-46 66h-74l-20-34z" fill="#2B2F33" />
      <path d="M150 474c18-32 62-46 100-34l-16 42-70 8z" fill="#0F1113" />
      <path d="M86 462c22-14 50-10 72 6l-10 16-58-8z" fill="#0F1113" />
      <path d="M246 432l22-40 34-6" fill="none" stroke="#16181A" strokeWidth="9" strokeLinecap="round" />
      <path d="M262 420l30-8 12 24-32 10z" fill="#E8F2EC" />
    </svg>
  );
}
