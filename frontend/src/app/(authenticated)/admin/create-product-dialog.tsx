"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldError } from "@/components/shared/field-error";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type {
  CategoryResponse,
  CreateProductRequest,
  ProductModifierGroup,
  ProductResponse,
  RecipeIngredientInput,
} from "@/lib/types";
import { ProductMediaFields, type ProductMediaState } from "./product-media-fields";
import { ProductModifiersEditor } from "./product-modifiers-editor";
import { ProductRecipeEditor } from "./product-recipe-editor";

const NO_CATEGORY = "none";

const INITIAL_MEDIA: ProductMediaState = {
  imageUrl: "",
  originalPrice: "",
  featured: false,
  spicy: false,
  vegetarian: false,
  glutenFree: false,
  isNew: false,
};

interface CreateProductDialogProps {
  categories: CategoryResponse[];
}

export function CreateProductDialog({ categories }: CreateProductDialogProps) {
  const [open, setOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string>(NO_CATEGORY);
  const [priceStr, setPriceStr] = useState("");
  const [media, setMedia] = useState<ProductMediaState>(INITIAL_MEDIA);
  const [modifierGroups, setModifierGroups] = useState<ProductModifierGroup[]>([]);
  const [recipeIngredients, setRecipeIngredients] = useState<RecipeIngredientInput[]>([]);
  const [autoDisableOnOutOfStock, setAutoDisableOnOutOfStock] = useState(false);
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (payload: CreateProductRequest) =>
      api.post<ProductResponse>(endpoints.products.create(), payload),
    onSuccess: (product) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all(true) });
      toast.success(`Producto "${product.name}" creado.`);
      setOpen(false);
      setCategoryId(NO_CATEGORY);
      setPriceStr("");
      setMedia(INITIAL_MEDIA);
      setModifierGroups([]);
      setRecipeIngredients([]);
      setAutoDisableOnOutOfStock(false);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const description = String(formData.get("description") ?? "").trim();
    const nameEn = String(formData.get("nameEn") ?? "").trim();
    const descriptionEn = String(formData.get("descriptionEn") ?? "").trim();
    const originalTrim = media.originalPrice.trim();

    createMutation.mutate({
      name: String(formData.get("name") ?? ""),
      description: description === "" ? undefined : description,
      price: Number(priceStr || formData.get("price")),
      categoryId: categoryId === NO_CATEGORY ? undefined : categoryId,
      imageUrl: media.imageUrl.trim() || null,
      originalPrice: originalTrim === "" ? null : Number(originalTrim),
      featured: media.featured,
      spicy: media.spicy,
      vegetarian: media.vegetarian,
      glutenFree: media.glutenFree,
      isNew: media.isNew,
      modifierGroups,
      nameEn: nameEn || null,
      descriptionEn: descriptionEn || null,
      recipeIngredients,
      autoDisableOnOutOfStock,
    });
  }

  const apiError = createMutation.error instanceof ApiError ? createMutation.error : null;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          createMutation.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="brand" className="gap-1.5 font-semibold shadow-xs">
          <PlusIcon className="size-4" />
          Nuevo producto
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Nuevo producto</DialogTitle>
          <DialogDescription>
            Agrega un platillo con foto real, insignias gastronómicas o precio de oferta.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {apiError && !hasFieldErrors && (
            <Alert variant="destructive">
              <AlertTitle>No se pudo crear el producto</AlertTitle>
              <AlertDescription>{apiError.message}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              name="name"
              required
              maxLength={160}
              placeholder="Ej. Tacos al Pastor (Orden de 5)"
              disabled={createMutation.isPending}
            />
            <FieldError error={apiError} field="name" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Descripción (opcional)</Label>
            <Textarea
              id="description"
              name="description"
              rows={2}
              placeholder="Ingredientes, preparación o acompañamiento..."
              disabled={createMutation.isPending}
            />
            <FieldError error={apiError} field="description" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="price">Precio de venta (MXN)</Label>
              <Input
                id="price"
                name="price"
                type="number"
                min={0}
                step="0.01"
                required
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                disabled={createMutation.isPending}
                className="font-mono font-bold"
              />
              <FieldError error={apiError} field="price" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="categoryId">Categoría (opcional)</Label>
              <Select
                value={categoryId}
                onValueChange={setCategoryId}
                disabled={createMutation.isPending}
              >
                <SelectTrigger id="categoryId" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CATEGORY}>Sin categoría</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <ProductMediaFields
            value={media}
            currentPrice={Number(priceStr || 0)}
            disabled={createMutation.isPending}
            onChange={(patch) => setMedia((prev) => ({ ...prev, ...patch }))}
          />

          <ProductModifiersEditor
            groups={modifierGroups}
            disabled={createMutation.isPending}
            onChange={setModifierGroups}
          />

          <ProductRecipeEditor
            value={recipeIngredients}
            onChange={setRecipeIngredients}
            autoDisableOnOutOfStock={autoDisableOnOutOfStock}
            onAutoDisableChange={setAutoDisableOnOutOfStock}
            salePrice={Number(priceStr || 0)}
            disabled={createMutation.isPending}
          />

          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-3">
            <p className="text-xs font-bold text-foreground">🌐 Traducción al inglés (opcional · Menú bilingüe)</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="nameEn" className="text-[11px] text-muted-foreground">Nombre (EN)</Label>
                <Input id="nameEn" name="nameEn" maxLength={160} placeholder="e.g. Al Pastor Tacos" disabled={createMutation.isPending} className="h-9 text-xs" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="descriptionEn" className="text-[11px] text-muted-foreground">Descripción (EN)</Label>
                <Input id="descriptionEn" name="descriptionEn" placeholder="Served with pineapple and cilantro" disabled={createMutation.isPending} className="h-9 text-xs" />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="submit"
              size="lg"
              variant="brand"
              disabled={createMutation.isPending}
              className="w-full sm:w-auto font-bold"
            >
              {createMutation.isPending ? "Guardando…" : "Crear producto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
