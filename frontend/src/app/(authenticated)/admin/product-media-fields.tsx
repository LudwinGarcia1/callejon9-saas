"use client";

import { useRef, useState } from "react";
import {
  FlameIcon,
  ImagePlusIcon,
  LeafIcon,
  SparklesIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
  UploadIcon,
  WheatOffIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { optimizeImageFile } from "@/lib/tenant-theme";
import { cn } from "@/lib/utils";

export interface ProductMediaState {
  imageUrl: string;
  originalPrice: string;
  featured: boolean;
  spicy: boolean;
  vegetarian: boolean;
  glutenFree: boolean;
  isNew: boolean;
}

interface ProductMediaFieldsProps {
  value: ProductMediaState;
  currentPrice: number;
  disabled?: boolean;
  onChange: (patch: Partial<ProductMediaState>) => void;
}

const CULINARY_TAGS: {
  key: keyof Pick<ProductMediaState, "featured" | "spicy" | "vegetarian" | "glutenFree" | "isNew">;
  label: string;
  emoji: string;
  icon: typeof StarIcon;
  activeClass: string;
}[] = [
  {
    key: "featured",
    label: "Recomendado del Chef",
    emoji: "⭐",
    icon: StarIcon,
    activeClass: "border-brand bg-brand/15 text-brand font-bold shadow-xs",
  },
  {
    key: "spicy",
    label: "Picante",
    emoji: "🌶️",
    icon: FlameIcon,
    activeClass: "border-rose-500/60 bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold shadow-xs",
  },
  {
    key: "vegetarian",
    label: "Vegetariano",
    emoji: "🌱",
    icon: LeafIcon,
    activeClass: "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold shadow-xs",
  },
  {
    key: "glutenFree",
    label: "Sin gluten",
    emoji: "🌾",
    icon: WheatOffIcon,
    activeClass: "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold shadow-xs",
  },
  {
    key: "isNew",
    label: "Nuevo",
    emoji: "✨",
    icon: SparklesIcon,
    activeClass: "border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold shadow-xs",
  },
];

/**
 * Campos avanzados de personalizacion de platillo: foto real optimizada a WebP,
 * precio anterior tachado (ofertas con calculo automatico de % ahorro) y 5
 * etiquetas gastronomicas interactivas para el Menu QR.
 */
export function ProductMediaFields({
  value,
  currentPrice,
  disabled,
  onChange,
}: ProductMediaFieldsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);

  async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Selecciona un archivo de imagen válido (JPG, PNG o WebP).");
      return;
    }
    try {
      setIsOptimizing(true);
      const dataUrl = await optimizeImageFile(file, 800, 800, 0.82);
      onChange({ imageUrl: dataUrl });
      toast.success("Foto del platillo cargada y optimizada.");
    } catch {
      toast.error("No se pudo procesar la foto del platillo.");
    } finally {
      setIsOptimizing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const parsedOriginal = value.originalPrice.trim() === "" ? null : Number(value.originalPrice);
  const hasDiscount =
    parsedOriginal !== null &&
    Number.isFinite(parsedOriginal) &&
    Number.isFinite(currentPrice) &&
    parsedOriginal > currentPrice &&
    parsedOriginal > 0;
  const discountPct = hasDiscount
    ? Math.round(((parsedOriginal - currentPrice) / parsedOriginal) * 100)
    : 0;

  return (
    <div className="space-y-4 rounded-xl border border-border/80 bg-muted/20 p-3.5">
      {/* 1. FOTO REAL DEL PLATILLO */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <ImagePlusIcon className="size-3.5 text-brand" />
            Foto real del platillo (opcional)
          </Label>
          {value.imageUrl && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange({ imageUrl: "" })}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive"
            >
              <Trash2Icon className="size-3" />
              Quitar foto
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-border/80 bg-background flex items-center justify-center">
            {value.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={value.imageUrl}
                alt="Vista previa del platillo"
                className="size-full object-cover"
              />
            ) : (
              <ImagePlusIcon className="size-5 text-muted-foreground/50" />
            )}
          </div>

          <div className="flex flex-1 flex-col gap-2 min-w-0">
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelected}
                className="hidden"
                aria-label="Subir foto del platillo"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || isOptimizing}
                onClick={() => fileRef.current?.click()}
                className="h-8 gap-1.5 text-xs border-brand/35 text-brand hover:bg-brand/10"
              >
                <UploadIcon className="size-3.5" />
                {isOptimizing ? "Optimizando…" : value.imageUrl ? "Cambiar foto" : "Subir foto"}
              </Button>
            </div>
            <Input
              type="text"
              value={value.imageUrl.startsWith("data:") ? "" : value.imageUrl}
              onChange={(e) => onChange({ imageUrl: e.target.value })}
              placeholder={
                value.imageUrl.startsWith("data:")
                  ? "Foto local cargada y optimizada (WebP)"
                  : "O pega una URL de imagen https://..."
              }
              disabled={disabled}
              className="h-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* 2. PRECIO ANTERIOR TACHADO (OFERTA) */}
      <div className="space-y-1.5 border-t border-border/60 pt-3">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="product-original-price" className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <TagIcon className="size-3.5 text-brand" />
            Precio anterior tachado · Oferta (opcional)
          </Label>
          {hasDiscount && (
            <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-extrabold text-rose-600 dark:text-rose-400">
              −{discountPct}% ahorro
            </span>
          )}
        </div>
        <Input
          id="product-original-price"
          aria-label="Precio anterior (oferta)"
          type="number"
          min={0}
          step="0.01"
          placeholder="Ej. 180.00 (debe ser mayor al precio actual)"
          value={value.originalPrice}
          onChange={(e) => onChange({ originalPrice: e.target.value })}
          disabled={disabled}
          className="h-9 font-mono text-xs"
        />
        <p className="text-[11px] text-muted-foreground">
          Si es mayor al precio de venta, el Menú QR mostrará el precio tachado y la insignia de descuento.
        </p>
      </div>

      {/* 3. ETIQUETAS GASTRONOMICAS */}
      <div className="space-y-2 border-t border-border/60 pt-3">
        <Label className="text-xs font-bold text-foreground">
          Etiquetas e insignias en el Menú QR
        </Label>
        <div className="flex flex-wrap gap-1.5">
          {CULINARY_TAGS.map((tag) => {
            const active = value[tag.key];
            return (
              <button
                key={tag.key}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => onChange({ [tag.key]: !active })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-all active:scale-95",
                  active
                    ? tag.activeClass
                    : "border-border/80 bg-background text-muted-foreground hover:border-brand/40 hover:text-foreground",
                )}
              >
                <span aria-hidden>{tag.emoji}</span>
                <span>{tag.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
