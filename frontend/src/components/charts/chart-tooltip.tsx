"use client";

interface ChartTooltipProps {
  /** Posicion horizontal, en porcentaje (0-100) del contenedor relativo. */
  xPercent: number;
  /** Posicion vertical, en porcentaje (0-100) del contenedor relativo. */
  yPercent: number;
  visible: boolean;
  children: React.ReactNode;
}

/**
 * Tooltip flotante elevado con proteccion contra recorte en bordes izquierdo/derecho.
 */
export function ChartTooltip({ xPercent, yPercent, visible, children }: ChartTooltipProps) {
  if (!visible) {
    return null;
  }

  const clampedX = Math.max(12, Math.min(88, xPercent));
  const clampedY = Math.max(16, Math.min(92, yPercent));

  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-xl border border-border/80 bg-popover/95 px-3 py-2 text-xs whitespace-nowrap text-popover-foreground shadow-xl backdrop-blur-md transition-all duration-150"
      style={{ left: `${clampedX}%`, top: `${clampedY}%` }}
    >
      {children}
    </div>
  );
}
