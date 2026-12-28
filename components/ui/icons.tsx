/**
 * Ikoner (inline SVG). Samme stil som golfbilskjermen (skjermergolfbil/components/cart/icons.tsx):
 * 24-rutenett, tykke runde streker, lesbare i sol. Felles ikoner (Bolt, Check, Warn, Cart, Clock, Info)
 * er tegnet likt der og her.
 */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 24): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
});

export const IconHome = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 11l8-7 8 7v9H4z" /></svg>
);
export const IconCalendar = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
);
export const IconBag = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 016 0v2" /></svg>
);
export const IconUser = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></svg>
);
export const IconShield = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const IconScreen = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /><circle cx="12" cy="10" r="1.5" fill="currentColor" stroke="none" /></svg>
);
export const IconCart = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 16V8h9l3 4h4v4" /><path d="M4 8V4h8" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></svg>
);
export const IconScooter = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="6" cy="17" r="2.5" /><circle cx="18" cy="17" r="2.5" /><path d="M8.5 17h7M15 5h2l1.5 9.5M9 12h6" /></svg>
);
export const IconCoach = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="9" cy="6" r="2.5" /><path d="M5 20v-5a4 4 0 0 1 8 0v5" /><path d="m14 4 6 14" /><circle cx="20" cy="19.5" r="1" fill="currentColor" stroke="none" /></svg>
);
export const IconGift = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C10 7.5 7.5 6.8 7.5 5A2 2 0 0 1 9.6 3c1.7 0 2.4 2.3 2.4 4.5ZM12 7.5c2 0 4.5-.7 4.5-2.5a2 2 0 0 0-2.1-2C12.7 3 12 5.3 12 7.5Z" /></svg>
);
export const IconFlag = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 21V4" /><path d="M6 4h11l-2.5 4L17 12H6" /></svg>
);
export const IconBalls = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 11h16l-2 9H6z" /><circle cx="9" cy="8" r="2.5" /><circle cx="15" cy="8" r="2.5" /><circle cx="12" cy="5" r="2.2" /></svg>
);
export const IconCourse = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20h16" /><path d="M7 20V9l5-5 5 5v11" /><path d="M10 20v-6h4v6" /></svg>
);
export const IconCoffee = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" /><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" /><path d="M8 3v3M12 3v3" /></svg>
);
export const IconAlert = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.01" /></svg>
);
export const IconWarn = IconAlert;
export const IconBolt = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p} fill="currentColor" stroke="none"><path d="M13 2 4 14h6l-1 8 9-12h-6z" /></svg>
);
export const IconCheck = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 12l5 5 9-10" /></svg>
);
export const IconInfo = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" /></svg>
);
export const IconClock = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const IconSearch = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);
export const IconLocate = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
);
export const IconPin = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
);
export const IconChevronRight = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M9 6l6 6-6 6" /></svg>
);
export const IconChevronDown = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 9l6 6 6-6" /></svg>
);
export const IconChevronLeft = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M15 6l-6 6 6 6" /></svg>
);
export const IconExternal = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
);
export const IconKey = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="8" cy="12" r="4" /><path d="M12 12h9M18 12v3M21 12v2" /></svg>
);
export const IconSun = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
);
export const IconMoon = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>
);
export const IconGroup = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="8" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M2.5 20a5.5 5.5 0 0 1 11 0M14 20a4 4 0 0 1 7.5-2" /></svg>
);
export const IconTrophy = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5v1.5A3.5 3.5 0 0 0 8 11M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20h7" /></svg>
);
export const IconArrowRight = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const IconArrowUpRight = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 17 17 7M8 7h9v9" /></svg>
);

/* Vær (værlinja på forsiden). Samme strek som resten. */
const CLOUD = "M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.2 4.4 4.4 0 0 0 7 18z";
export const IconCloud = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d={CLOUD} /></svg>
);
export const IconPartlyCloudy = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8 3v1.5M3.5 8H5M4.8 4.8l1 1M12.2 4.8l-1 1" /><path d="M5.6 11.2A3.5 3.5 0 0 1 11.4 7" /><path d="M9 20h8a3.5 3.5 0 0 0 .5-6.96A4.8 4.8 0 0 0 8.4 12.3 3.9 3.9 0 0 0 9 20z" /></svg>
);
export const IconRain = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 15h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 6.2 4.4 4.4 0 0 0 7 15z" /><path d="m8 18-1 2.5M12 18l-1 2.5M16 18l-1 2.5" /></svg>
);
export const IconSnow = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M7 15h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 6.2 4.4 4.4 0 0 0 7 15z" /><path d="M8 19h.01M12 20h.01M16 19h.01M10 22h.01M14 22h.01" /></svg>
);
export const IconWind = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 9h11a3 3 0 1 0-3-3" /><path d="M3 13h15a3 3 0 1 1-3 3" /><path d="M3 17h6" /></svg>
);
export const IconDrop = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3.5s-6 6.6-6 10.8a6 6 0 0 0 12 0C18 10.1 12 3.5 12 3.5z" /></svg>
);

/* Fra designpakke v4 (clubkey-design/ikoner og referansesidene). */
export const IconHeart = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z" /></svg>
);
export const IconPlus = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconMinus = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 12h14" /></svg>
);
export const IconStar = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9-4.3-4.1 5.9-.8z" /></svg>
);
export const IconClose = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconDriver = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20l9-9M13 11l3-7 4 4-7 3z" /></svg>
);
export const IconShieldPlain = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" /></svg>
);
export const IconBell = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 16V11a6 6 0 0112 0v5l2 2H4z" /><path d="M10 21h4" /></svg>
);
export const IconCard = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /></svg>
);
export const IconReceipt = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>
);
export const IconLock = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
);
export const IconLogout = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" /></svg>
);
export const IconBallsTab = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 10h16l-2 10H6z" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="7" r="2" /><circle cx="12" cy="4.5" r="2" /></svg>
);

/** Retningspil (fylt). Peker opp; roteres dit vinden blåser. */
export const IconDirection = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p} fill="currentColor" stroke="none"><path d="M12 3l6 9h-4v9h-4v-9H6z" /></svg>
);
/** Sol og sky i farger (værlinja). */
export const IconSunCloud = ({ size, ...p }: P) => (
  <svg width={size ?? 24} height={size ?? 24} viewBox="0 0 24 24" aria-hidden {...p}>
    <circle cx="9" cy="10" r="4" fill="var(--ck-sun)" />
    <path d="M7 19h10a4 4 0 000-8 5 5 0 00-9.6 1.6A3.2 3.2 0 007 19z" fill="currentColor" />
  </svg>
);
/** Sol i farger. */
export const IconSunFilled = ({ size, ...p }: P) => (
  <svg width={size ?? 24} height={size ?? 24} viewBox="0 0 24 24" aria-hidden {...p}>
    <circle cx="12" cy="12" r="5" fill="var(--ck-sun)" />
    <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="var(--ck-sun)" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
/** Bøtte med baller (Rangeballer: velg størrelse). `full` gir en full bøtte. */
export const IconBucket = ({ size = 64, full = false, ...p }: P & { full?: boolean }) => {
  const balls = full
    ? [[14, 46], [22, 46], [30, 46], [38, 46], [46, 46], [18, 38], [26, 38], [34, 38], [42, 38], [22, 30], [30, 30], [38, 30], [26, 22], [34, 22]]
    : [[14, 46], [22, 46], [30, 46], [38, 46], [46, 46], [18, 38], [26, 38], [34, 38], [42, 38]];
  return (
    <svg width={size} height={(size * 60) / 64} viewBox="0 0 64 60" aria-hidden {...p}>
      {balls.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4" fill="var(--ck-white)" stroke="var(--ck-ball-edge)" strokeWidth=".8" />
      ))}
      <path d="M8 18h48l-5 38a3 3 0 01-3 2.6H16a3 3 0 01-3-2.6z" fill="var(--sg-bucket)" stroke="var(--sg-signal)" strokeWidth="2" />
      <path d="M14 18c0-8 8-14 18-14s18 6 18 14" fill="none" stroke="var(--ck-bucket-handle)" strokeWidth="2" />
    </svg>
  );
};
export const IconBulb = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0c-.6.5-.9 1.100-1 2h-5c-.1-.9-.4-1.500-1-2z" /></svg>
);
export const IconAbove = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="2.800" /></svg>
);
export const IconFly = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M21 3 3 10.500l7 3.500 3.500 7z" /><path d="M21 3 10 14" /></svg>
);
export const IconScoreCard = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 8.500h16M9.500 8.500V21M14.800 8.500V21M4 14.500h16" /></svg>
);

/** Ansikt i en ramme: Face ID, fingeravtrykk eller skjermlås. */
export const IconFace = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2M9 9.5v1M15 9.5v1M12 9.5v3h-1M9 15.5c1.8 1.3 4.2 1.3 6 0" /></svg>
);
export const IconWalk = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="13" cy="4" r="1.6" fill="currentColor" /><path d="M8 11l3.5-3 2.5 3 3 1.2M11.5 8l-1 6 3 3 1 4.5M10.5 14L7 21" /></svg>
);
