import { cn } from "@/lib/format";

type LogoSize = "xs" | "sm" | "md" | "lg";

const sizeClasses: Record<LogoSize, string> = {
  xs: "h-6 w-auto",
  sm: "h-8 w-auto",
  md: "h-10 w-auto",
  lg: "h-14 w-auto",
};

export function BrandLogo({
  size = "sm",
  alt = "QWCA logo",
  className,
}: {
  size?: LogoSize;
  alt?: string;
  className?: string;
}) {
  return (
    // Local static brand mark served from public/logo.png (works cleanly in print too)
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.png"
      alt={alt}
      width={183}
      height={128}
      className={cn("shrink-0 object-contain", sizeClasses[size], className)}
    />
  );
}
