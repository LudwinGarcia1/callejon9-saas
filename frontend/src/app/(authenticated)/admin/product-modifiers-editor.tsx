"use client";

import { PlusIcon, SlidersHorizontalIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProductModifierGroup, ProductModifierOption } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ProductModifiersEditorProps {
  groups: ProductModifierGroup[];
  disabled?: boolean;
  onChange: (next: ProductModifierGroup[]) => void;
}

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

const QUICK_MODIFIER_TEMPLATES: ReadonlyArray<{
  label: string;
  build: () => ProductModifierGroup;
}> = [
  {
    label: "🥩 Término de carne",
    build: () => ({
      id: makeId("grp"),
      name: "Término de cocción",
      nameEn: "Cooking temperature",
      required: true,
      multiSelect: false,
      maxSelect: null,
      options: [
        { id: makeId("opt"), name: "Término medio", nameEn: "Medium", priceDelta: 0 },
        { id: makeId("opt"), name: "Tres cuartos", nameEn: "Medium well", priceDelta: 0 },
        { id: makeId("opt"), name: "Bien cocido", nameEn: "Well done", priceDelta: 0 },
      ],
    }),
  },
  {
    label: "🌶️ Salsa a elegir",
    build: () => ({
      id: makeId("grp"),
      name: "Salsa a elegir",
      nameEn: "Choose sauce",
      required: false,
      multiSelect: false,
      maxSelect: null,
      options: [
        { id: makeId("opt"), name: "Verde", nameEn: "Green salsa", priceDelta: 0 },
        { id: makeId("opt"), name: "Roja tatemada", nameEn: "Roasted red salsa", priceDelta: 0 },
        { id: makeId("opt"), name: "Habanero", nameEn: "Habanero", priceDelta: 10 },
      ],
    }),
  },
  {
    label: "🥑 Extras con costo",
    build: () => ({
      id: makeId("grp"),
      name: "Extras",
      nameEn: "Add-ons",
      required: false,
      multiSelect: true,
      maxSelect: 4,
      options: [
        { id: makeId("opt"), name: "Extra guacamole", nameEn: "Extra guacamole", priceDelta: 25 },
        { id: makeId("opt"), name: "Queso gratinado", nameEn: "Melted cheese", priceDelta: 20 },
        { id: makeId("opt"), name: "Tocino crujiente", nameEn: "Crispy bacon", priceDelta: 30 },
      ],
    }),
  },
  {
    label: "🥛 Tipo de leche",
    build: () => ({
      id: makeId("grp"),
      name: "Tipo de leche",
      nameEn: "Milk choice",
      required: true,
      multiSelect: false,
      maxSelect: null,
      options: [
        { id: makeId("opt"), name: "Entera", nameEn: "Whole milk", priceDelta: 0 },
        { id: makeId("opt"), name: "Deslactosada", nameEn: "Lactose-free", priceDelta: 5 },
        { id: makeId("opt"), name: "Leche de almendra", nameEn: "Almond milk", priceDelta: 15 },
      ],
    }),
  },
];

export function ProductModifiersEditor({
  groups,
  disabled,
  onChange,
}: ProductModifiersEditorProps) {
  function updateGroup(index: number, patch: Partial<ProductModifierGroup>) {
    onChange(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  }

  function removeGroup(index: number) {
    onChange(groups.filter((_, i) => i !== index));
  }

  function addEmptyGroup() {
    onChange([
      ...groups,
      {
        id: makeId("grp"),
        name: "",
        nameEn: "",
        required: false,
        multiSelect: true,
        maxSelect: null,
        options: [{ id: makeId("opt"), name: "", nameEn: "", priceDelta: 0 }],
      },
    ]);
  }

  function updateOption(
    groupIndex: number,
    optIndex: number,
    patch: Partial<ProductModifierOption>,
  ) {
    const group = groups[groupIndex];
    const nextOptions = group.options.map((opt, idx) =>
      idx === optIndex ? { ...opt, ...patch } : opt,
    );
    updateGroup(groupIndex, { options: nextOptions });
  }

  function addOption(groupIndex: number) {
    const group = groups[groupIndex];
    updateGroup(groupIndex, {
      options: [...group.options, { id: makeId("opt"), name: "", nameEn: "", priceDelta: 0 }],
    });
  }

  function removeOption(groupIndex: number, optIndex: number) {
    const group = groups[groupIndex];
    updateGroup(groupIndex, {
      options: group.options.filter((_, idx) => idx !== optIndex),
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/15 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold flex items-center gap-1.5 text-foreground">
            <SlidersHorizontalIcon className="size-3.5 text-brand" />
            Modificadores y extras con costo (opcional)
          </p>
          <p className="text-[11px] text-muted-foreground">
            Define opciones obligatorias o extras con precio adicional que el cliente elige en el Menú QR.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={addEmptyGroup}
          className="h-7 gap-1 text-[11px]"
        >
          <PlusIcon className="size-3" /> Nuevo grupo
        </Button>
      </div>

      {/* Plantillas 1-clic */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_MODIFIER_TEMPLATES.map((tpl) => (
          <button
            key={tpl.label}
            type="button"
            disabled={disabled}
            onClick={() => onChange([...groups, tpl.build()])}
            className="rounded-lg border border-border/80 bg-background px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:border-brand/50 hover:text-foreground transition-colors"
          >
            + {tpl.label}
          </button>
        ))}
      </div>

      {groups.length > 0 && (
        <div className="space-y-3">
          {groups.map((group, gIdx) => (
            <div
              key={group.id}
              className="rounded-xl border border-border bg-card/80 p-3 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Nombre del grupo (ES)</Label>
                    <Input
                      value={group.name}
                      disabled={disabled}
                      placeholder="Ej. Extras, Término de carne"
                      onChange={(e) => updateGroup(gIdx, { name: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Nombre inglés (EN, opcional)</Label>
                    <Input
                      value={group.nameEn ?? ""}
                      disabled={disabled}
                      placeholder="e.g. Add-ons"
                      onChange={(e) => updateGroup(gIdx, { nameEn: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  aria-label="Eliminar grupo de modificadores"
                  onClick={() => removeGroup(gIdx)}
                  className="h-8 px-2 text-muted-foreground hover:text-destructive"
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => updateGroup(gIdx, { required: !group.required })}
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-semibold transition-colors",
                    group.required
                      ? "border-brand bg-brand/15 text-brand"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {group.required ? "✓ Obligatorio" : "Opcional"}
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => updateGroup(gIdx, { multiSelect: !group.multiSelect })}
                  className={cn(
                    "rounded-md border px-2 py-0.5 font-semibold transition-colors",
                    group.multiSelect
                      ? "border-brand bg-brand/15 text-brand"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {group.multiSelect ? "Selección múltiple" : "Selección única"}
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                {group.options.map((opt, oIdx) => (
                  <div key={opt.id} className="grid grid-cols-[1fr_1fr_84px_28px] items-center gap-1.5">
                    <Input
                      value={opt.name}
                      disabled={disabled}
                      placeholder="Opción (ES)"
                      onChange={(e) => updateOption(gIdx, oIdx, { name: e.target.value })}
                      className="h-8 text-xs"
                    />
                    <Input
                      value={opt.nameEn ?? ""}
                      disabled={disabled}
                      placeholder="English (opc.)"
                      onChange={(e) => updateOption(gIdx, oIdx, { nameEn: e.target.value })}
                      className="h-8 text-xs"
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.50"
                      value={opt.priceDelta}
                      disabled={disabled}
                      aria-label="Costo extra"
                      onChange={(e) =>
                        updateOption(gIdx, oIdx, { priceDelta: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="h-8 font-mono text-xs font-bold"
                    />
                    <button
                      type="button"
                      disabled={disabled || group.options.length <= 1}
                      onClick={() => removeOption(gIdx, oIdx)}
                      aria-label="Quitar opción"
                      className="flex h-8 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive disabled:opacity-30"
                    >
                      <Trash2Icon className="size-3.5" />
                    </button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => addOption(gIdx)}
                  className="h-7 gap-1 px-2 text-[11px] text-brand"
                >
                  <PlusIcon className="size-3" /> Agregar opción
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
