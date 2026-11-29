import { Label } from "@/components/ui/label";

interface ProductMenuFlagsProps {
  /** Prefijo de los id, para que dos dialogos abiertos no compartan etiquetas. */
  idPrefix: string;
  defaultVegetarian?: boolean;
  defaultSpicy?: boolean;
  disabled?: boolean;
}

/**
 * Marcas que el comensal ve y filtra en el menu QR. «Popular» no va aqui:
 * se calcula con las ventas. Los valores viajan en el formulario como
 * casillas `vegetarian` y `spicy`; ver {@link readProductMenuFlags}.
 */
export function ProductMenuFlags({ idPrefix, defaultVegetarian, defaultSpicy, disabled }: ProductMenuFlagsProps) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Marcas en el menú QR</legend>
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-vegetarian`}
          name="vegetarian"
          type="checkbox"
          defaultChecked={defaultVegetarian}
          disabled={disabled}
          className="size-4 accent-[var(--primary)]"
        />
        <Label htmlFor={`${idPrefix}-vegetarian`} className="font-normal">Vegetariano</Label>
      </div>
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-spicy`}
          name="spicy"
          type="checkbox"
          defaultChecked={defaultSpicy}
          disabled={disabled}
          className="size-4 accent-[var(--primary)]"
        />
        <Label htmlFor={`${idPrefix}-spicy`} className="font-normal">Picante</Label>
      </div>
    </fieldset>
  );
}

/** Lee las casillas de {@link ProductMenuFlags}: una casilla sin marcar no viaja en el FormData. */
export function readProductMenuFlags(formData: FormData): { vegetarian: boolean; spicy: boolean } {
  return { vegetarian: formData.has("vegetarian"), spicy: formData.has("spicy") };
}
