/** Decorative hero illustration (generic sedan line-art). Swap for a real banner image via Admin/assets later. */
export function HeroCar({ className = '' }: { className?: string }) {
  return (
    <div className={`relative ${className}`} aria-hidden>
      <div className="absolute inset-x-8 bottom-6 h-10 rounded-full bg-brand-secondary/40 blur-2xl" />
      <svg viewBox="0 0 560 260" className="relative w-full animate-drive drop-shadow-[0_30px_40px_rgb(0_0_0/0.35)]">
        <defs>
          <linearGradient id="hc-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5b9bd5" />
            <stop offset="0.55" stopColor="#3778bb" />
            <stop offset="1" stopColor="#173b67" />
          </linearGradient>
          <linearGradient id="hc-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#eaf3fc" stopOpacity="0.95" />
            <stop offset="1" stopColor="#9cc4ea" stopOpacity="0.75" />
          </linearGradient>
          <linearGradient id="hc-shine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.35" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g className="animate-float">
          <path d="M40 178c4-26 18-42 44-50l92-30c18-6 36-26 64-34 30-8 82-8 110 4 30 12 52 34 76 42l54 12c30 6 46 22 46 54v16c0 10-8 18-18 18h-36a52 52 0 0 0-104 0H206a52 52 0 0 0-104 0H58c-10 0-18-8-18-18z" fill="url(#hc-body)" />
          <path d="M196 100c16-14 38-24 62-26h76c24 2 44 14 62 34l22 20H178z" fill="url(#hc-glass)" />
          <path d="M290 74v54M178 128h242" stroke="#173b67" strokeOpacity=".35" strokeWidth="3" />
          <path d="M60 168h440" stroke="#fff" strokeOpacity=".25" strokeWidth="2" strokeLinecap="round" />
          <rect x="196" y="82" width="230" height="10" rx="5" fill="url(#hc-shine)" opacity=".6" />
          <path d="M498 150h26c6 0 10 4 10 10v6h-36z" fill="#fff" opacity=".9" />
          <path d="M44 156h22v18H44z" fill="#e9a23b" opacity=".85" />
          <g>
            <circle cx="154" cy="212" r="42" fill="#10243e" />
            <circle cx="154" cy="212" r="26" fill="#cfe0f2" />
            <circle cx="154" cy="212" r="9" fill="#173b67" />
            <circle cx="430" cy="212" r="42" fill="#10243e" />
            <circle cx="430" cy="212" r="26" fill="#cfe0f2" />
            <circle cx="430" cy="212" r="9" fill="#173b67" />
          </g>
        </g>
        <path d="M10 252h540" stroke="#fff" strokeOpacity=".18" strokeWidth="3" strokeLinecap="round" strokeDasharray="26 18" />
      </svg>
    </div>
  );
}
