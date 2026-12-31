/** The Daily Grace mark: a light blue Bible with a cross on its cover. */
export default function Logo({ size = 42 }: { size?: number }) {
  return (
    <svg className="brand-logo" width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M12 3h26a4 4 0 0 1 4 4v31H12a6 6 0 0 0-6 6V9a6 6 0 0 1 6-6Z" fill="#6fc1f0" />
      <path d="M12 3h1v35h-1a6 6 0 0 0-6 6V9a6 6 0 0 1 6-6Z" fill="#49a6de" />
      <path d="M12 38h30v7H12a3.5 3.5 0 0 1 0-7Z" fill="#fff" stroke="#49a6de" strokeWidth="2" strokeLinejoin="round" />
      <path d="M13 41.5h28" stroke="#b9e0f8" strokeWidth="1.5" />
      <path d="M25.5 8.500h4.500v6.500h6.500v4.500h-6.500V33h-4.500V19.500H19V15h6.500Z" fill="#fff" />
    </svg>
  )
}
