import { BarChart3Icon } from "lucide-react";

/**
 * Estado vacio de una grafica. Mantiene una presencia sobria y clara.
 */
export function ChartEmpty({
  message = "No hay ventas en el rango seleccionado.",
}: {
  message?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 px-4 py-10 text-center">
      <div className="mb-2.5 flex size-10 items-center justify-center rounded-full bg-muted/60 text-muted-foreground">
        <BarChart3Icon className="size-5" />
      </div>
      <p className="eyebrow">Sin datos en el periodo</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">{message}</p>
    </div>
  );
}
