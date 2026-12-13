export default function Logo({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-label="ODV app">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f8fe0" />
          <stop offset="1" stopColor="#0f2547" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#lg)" />
      <circle cx="32" cy="32" r="17" fill="none" stroke="#fff" strokeWidth="3.5" />
      <path d="M17 26c8 3 22 3 30-4M19 41c8-6 18-9 28-6M32 15c-6 8-7 22 0 34" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="14" r="5" fill="#ec4f93" />
    </svg>
  )
}
