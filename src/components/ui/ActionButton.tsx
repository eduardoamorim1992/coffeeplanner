import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type ActionButtonVariant = "primary" | "secondary" | "accent";
type ActionButtonSize = "sm" | "md";

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ActionButtonVariant;
  size?: ActionButtonSize;
  icon?: ReactNode;
};

/**
 * Botão padrão do sistema: plano, cantos discretos.
 *  - primary: ação principal da tela (uma por vez, de preferência)
 *  - secondary: ações comuns
 *  - accent: ação secundária com destaque leve (ícone na cor do tema)
 */
const variantClass: Record<ActionButtonVariant, string> = {
  primary:
    "bg-primary text-primary-foreground hover:bg-primary/90 shadow-button",
  secondary:
    "border border-input bg-background text-foreground shadow-control hover:bg-muted [&_svg]:text-muted-foreground hover:[&_svg]:text-foreground",
  accent:
    "border border-input bg-background text-foreground shadow-control hover:bg-muted [&_svg]:text-primary",
};

const sizeClass: Record<ActionButtonSize, string> = {
  sm: "h-9 px-3 text-sm sm:h-8 sm:text-[13px]",
  md: "h-10 px-4 text-sm",
};

export function ActionButton({
  className,
  variant = "secondary",
  size = "sm",
  icon,
  children,
  ...props
}: ActionButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        variantClass[variant],
        sizeClass[size],
        className
      )}
    >
      {icon ? <span className="inline-flex shrink-0">{icon}</span> : null}
      {children}
    </button>
  );
}
