import React, { useId } from 'react';

type Props = { size?: number; mood?: 'happy' | 'wink' | 'think'; className?: string; float?: boolean };

export default function Mascot({ size = 120, mood = 'happy', className = '', float = false }: Props) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const body = `mbody${rawId}`, ear = `mear${rawId}`, glow = `mglow${rawId}`;
  const sparkle = (x: number, y: number, s: number, fill: string, o = 1) =>
    `M ${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z`;

  const eyes = mood === 'wink' ? (
    <>
      <ellipse className="mascot-eye" cx="132" cy="166" rx="15" ry="19" fill="#1b1d22" />
      <circle cx="137" cy="159" r="5" fill="#fff" />
      <path d="M196 168 Q212 152 228 168" fill="none" stroke="#1b1d22" strokeWidth="10" strokeLinecap="round" />
    </>
  ) : mood === 'think' ? (
    <>
      <ellipse className="mascot-eye" cx="132" cy="160" rx="15" ry="17" fill="#1b1d22" />
      <ellipse className="mascot-eye" cx="212" cy="160" rx="15" ry="17" fill="#1b1d22" />
      <circle cx="137" cy="154" r="5" fill="#fff" />
      <circle cx="217" cy="154" r="5" fill="#fff" />
    </>
  ) : (
    <>
      <ellipse className="mascot-eye" cx="132" cy="164" rx="15" ry="20" fill="#1b1d22" />
      <ellipse className="mascot-eye" cx="212" cy="164" rx="15" ry="20" fill="#1b1d22" />
      <circle cx="137" cy="157" r="5.5" fill="#fff" />
      <circle cx="217" cy="157" r="5.5" fill="#fff" />
      <circle cx="127" cy="171" r="2.6" fill="#fff" opacity=".85" />
      <circle cx="207" cy="171" r="2.6" fill="#fff" opacity=".85" />
    </>
  );

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 340 340"
      className={`mascot-svg ${float ? 'mascot-float' : ''} ${className}`}
      aria-label="小星"
    >
      <defs>
        <linearGradient id={body} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe2a0" /><stop offset=".55" stopColor="#ffc24a" /><stop offset="1" stopColor="#e8a05c" />
        </linearGradient>
        <linearGradient id={ear} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6ddc4" /><stop offset="1" stopColor="#e3a97c" />
        </linearGradient>
        <radialGradient id={glow} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#ffd07a" stopOpacity=".55" /><stop offset="1" stopColor="#ffd07a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="170" cy="180" r="160" fill={`url(#${glow})`} />
      <g stroke="#1b1d22" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round">
        <path d="M82 118 L66 38 Q64 22 82 30 L154 86 Z" fill={`url(#${body})`} />
        <path d="M258 118 L274 38 Q276 22 258 30 L186 86 Z" fill={`url(#${body})`} />
        <path d="M98 100 L88 56 L132 88 Z" fill={`url(#${ear})`} strokeWidth="0" />
        <path d="M242 100 L252 56 L208 88 Z" fill={`url(#${ear})`} strokeWidth="0" />
        <path d="M170 72 L276 118 Q308 132 300 176 L282 236 Q268 288 212 304 L170 318 L128 304 Q72 288 58 236 L40 176 Q32 132 64 118 Z" fill={`url(#${body})`} />
        <path d="M92 128 Q170 156 248 128" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="2 14" opacity=".75" />
        <ellipse cx="72" cy="226" rx="20" ry="28" fill="#ffc24a" transform="rotate(22 72 226)" />
        <ellipse cx="268" cy="226" rx="20" ry="28" fill="#ffc24a" transform="rotate(-22 268 226)" />
        <ellipse cx="128" cy="306" rx="30" ry="18" fill="#f5b23c" />
        <ellipse cx="212" cy="306" rx="30" ry="18" fill="#f5b23c" />
      </g>
      {eyes}
      <ellipse cx="104" cy="192" rx="18" ry="10" fill="#d98466" opacity=".85" />
      <ellipse cx="240" cy="192" rx="18" ry="10" fill="#d98466" opacity=".85" />
      {mood === 'think'
        ? <ellipse cx="172" cy="198" rx="8" ry="10" fill="#1b1d22" />
        : <path d="M154 190 Q163 202 172 191 Q181 202 190 190" fill="none" stroke="#1b1d22" strokeWidth="8" strokeLinecap="round" />}
      <path d="M170 210 L178 218 L170 226 L162 218 Z" fill="#b85c38" stroke="#1b1d22" strokeWidth="5" strokeLinejoin="round" />
      <path d="M48 178 C44 94 110 58 170 58 C230 58 296 94 292 178" fill="none" stroke="#1b1d22" strokeWidth="20" strokeLinecap="round" />
      <path d="M48 178 C44 94 110 58 170 58 C230 58 296 94 292 178" fill="none" stroke="#22b8cf" strokeWidth="10" strokeLinecap="round" />
      <rect x="26" y="160" width="38" height="62" rx="18" fill="#22b8cf" stroke="#1b1d22" strokeWidth="9" />
      <rect x="276" y="160" width="38" height="62" rx="18" fill="#22b8cf" stroke="#1b1d22" strokeWidth="9" />
      <path d="M298 212 Q302 250 254 256" fill="none" stroke="#1b1d22" strokeWidth="8" strokeLinecap="round" />
      <circle cx="250" cy="256" r="11" fill="#b85c38" stroke="#1b1d22" strokeWidth="7" />
      <path d={sparkle(36, 90, 14)} fill="#b85c38" opacity=".9" />
      <path d={sparkle(306, 100, 11)} fill="#22b8cf" opacity=".9" />
    </svg>
  );
}
