interface SekopLogoProps {
  className?: string;
}

export function SekopLogo({ className = 'w-7 h-7' }: SekopLogoProps) {
  return (
    <img
      src="/sekop-logo-mark.png"
      alt="Logo Sekop"
      className={`${className} shrink-0 object-contain drop-shadow-xs`}
      draggable={false}
    />
  );
}
