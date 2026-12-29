import { useState } from 'react';
import { isSafeImageSrc } from '../lib/format';

interface MoviePosterProps {
  title: string;
  genre: string;
  language?: string;
  posterUrl?: string;
  className?: string;
  aspectClass?: string;
}

const PALETTES: Array<{ bg: string; accent: string; line: string }> = [
  { bg: 'from-[#1B1218] via-[#0F1320] to-[#090B12]', accent: '#E11D48', line: 'rgba(225,29,72,0.35)' },
  { bg: 'from-[#101B29] via-[#0C121E] to-[#070A10]', accent: '#F59E0B', line: 'rgba(245,158,11,0.32)' },
  { bg: 'from-[#151828] via-[#0E111B] to-[#080A10]', accent: '#38BDF8', line: 'rgba(56,189,248,0.28)' },
  { bg: 'from-[#1D1614] via-[#120F12] to-[#080A10]', accent: '#FB7185', line: 'rgba(251,113,133,0.32)' },
];

export function MoviePoster({
  title,
  genre,
  language,
  posterUrl,
  className = '',
  aspectClass = 'aspect-[3/4]',
}: MoviePosterProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const canShowImage = Boolean(posterUrl && isSafeImageSrc(posterUrl) && !imgFailed);

  const hash = title.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palette = PALETTES[hash % PALETTES.length];

  if (canShowImage) {
    return (
      <div className={`relative overflow-hidden bg-[#111622] ${aspectClass} ${className}`}>
        <img
          src={posterUrl}
          alt={`${title} movie poster`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      </div>
    );
  }

  // Bespoke editorial festival-style typographic poster fallback
  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette.bg} ${aspectClass} ${className} flex flex-col justify-between p-5 border border-white/[0.06]`}
    >
      <svg
        viewBox="0 0 240 320"
        className="absolute inset-0 h-full w-full opacity-50 pointer-events-none"
        aria-hidden="true"
      >
        <circle cx={hash % 2 === 0 ? 185 : 55} cy={110} r={92} fill="none" stroke={palette.line} strokeWidth="1.2" />
        <circle cx={hash % 2 === 0 ? 185 : 55} cy={110} r={54} fill="none" stroke={palette.line} strokeWidth="0.8" />
        <line x1="0" y1="224" x2="240" y2="224" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1="20" y1="0" x2="20" y2="320" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] tracking-wider text-slate-400">
        <span>{genre}</span>
        {language ? <span>{language}</span> : null}
      </div>

      <div className="relative z-10 my-auto">
        <div
          className="h-0.5 w-8 mb-3"
          style={{ backgroundColor: palette.accent }}
        />
        <p className="font-display text-2xl font-semibold leading-tight text-white tracking-tight">
          {title}
        </p>
      </div>

      <div className="relative z-10 text-[11px] text-slate-400 tracking-wide">
        CineBook Selection
      </div>
    </div>
  );
}
