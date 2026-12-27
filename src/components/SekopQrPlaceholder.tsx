interface SekopQrPlaceholderProps {
  className?: string;
}

/**
 * Clean geometric placeholder QR code for Sekop when Owner has not uploaded a custom QRIS image yet.
 */
export function SekopQrPlaceholder({ className = 'w-44 h-44' }: SekopQrPlaceholderProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-[#E5E7EB] bg-white p-3 ${className}`}
    >
      <svg
        viewBox="0 0 21 21"
        className="h-full w-full text-[#111827]"
        shapeRendering="crispEdges"
        role="img"
        aria-label="Placeholder QRIS Sekop"
      >
        <rect width="21" height="21" fill="#FFFFFF" />
        {/* Top-left finder */}
        <path
          fill="currentColor"
          d="M0 0h7v7H0V0zm1 1v5h5V1H1zm1 1h3v3H2V2z"
        />
        {/* Top-right finder */}
        <path
          fill="currentColor"
          d="M14 0h7v7h-7V0zm1 1v5h5V1h-5zm1 1h3v3h-3V2z"
        />
        {/* Bottom-left finder */}
        <path
          fill="currentColor"
          d="M0 14h7v7H0v-7zm1 1v5h5v-5H1zm1 1h3v3H2v-3z"
        />
        {/* Timing & decorative matrix modules */}
        <path
          fill="currentColor"
          d="M8 1h1v1H8zm2 0h1v2h-1zm2 1h1v1h-1zM8 4h2v1H8zm3 1h2v1h-2zM9 6h1v1H9zm2 0h1v1h-1z
             M0 8h2v1H0zm3 0h1v2H3zm2 1h2v1H5zM1 10h1v2H1zm3 1h1v1H4zm2 1h1v1H6z
             M8 8h2v2H8zm3 0h1v1h-1zm2 1h2v1h-2zm3-1h1v2h-1zm2 0h3v1h-3z
             M9 11h3v1H9zm4 0h1v2h-1zm2 1h2v1h-2zm3-1h1v3h-1z
             M8 13h2v1H8zm3 1h1v1h-1zm3-1h1v1h-1zm2 1h2v2h-2zm3 0h2v1h-2z
             M8 15h1v2H8zm2 1h2v1h-2zm3 0h2v1h-2zm4 1h1v2h-1zm2 0h2v1h-2z
             M8 18h2v3H8zm3 0h1v2h-1zm2 1h3v2h-3zm4 0h2v1h-2zm2 1h2v1h-2z"
        />
        {/* Center brand dot */}
        <rect x="9.2" y="9.2" width="2.6" height="2.6" rx="0.5" fill="#0F766E" />
      </svg>
    </div>
  );
}
