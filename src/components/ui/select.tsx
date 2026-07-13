import { forwardRef, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Select nativo estilizado (accesible y perfecto en móvil: abre el picker del
 * sistema operativo). `leading` permite el ícono/emoji a la izquierda como en
 * el prototipo ("Gasto" con punto rojo, moneda con bandera, etc.).
 */
export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { leading?: ReactNode }
>(({ className, leading, children, ...props }, ref) => (
  <div className={cn("relative", className)}>
    {leading && (
      <span className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center [&_svg]:size-4">
        {leading}
      </span>
    )}
    <select
      ref={ref}
      className={cn(
        "h-11 w-full appearance-none rounded-xl border border-input bg-card pr-9 text-sm font-medium text-foreground shadow-xs transition-colors",
        leading ? "pl-9" : "pl-3.5",
        "focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring/40",
        "disabled:cursor-not-allowed disabled:opacity-50",
      )}
      {...props}
    >
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
  </div>
));
Select.displayName = "Select";

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "min-h-[76px] w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm text-foreground shadow-xs transition-colors",
      "placeholder:text-muted-foreground/70",
      "focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring/40",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
