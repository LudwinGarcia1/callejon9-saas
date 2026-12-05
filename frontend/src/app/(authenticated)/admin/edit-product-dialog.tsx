"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
  ProductModifierGroup,
  ProductResponse,
  RecipeIngredientInput,
  UpdateProductRequest,
} from "@/lib/types";
import { ProductMediaFields, type ProductMediaState } from "./product-media-fields";
import { ProductModifiersEditor } from "./product-modifiers-editor";
import { ProductRecipeEditor } from "./product-recipe-editor";

const NO_CATEGORY = "none";

interface EditProductDialogProps {
  product: ProductResponse | null;
  categories: CategoryResponse[];
  onOpenChange: (open: boolean) => void;
}

export function EditProductDialog({ product, categories, onOpenChange }: EditProductDialogProps) {
  const [categoryId, setCategoryId] = useState<string>(product?.categoryId ?? NO_CATEGORY);
  const [priceStr, setPriceStr] = useState<string>(
    product?.price !== undefined ? String(product.price) : "",
  );
  const [media, setMedia] = useState<ProductMediaState>({
    imageUrl: product?.imageUrl ?? "",
    originalPrice:
      product?.originalPrice !== undefined && product?.originalPrice !== null
        ? String(product.originalPrice)
        : "",
    featured: Boolean(product?.featured),
    spicy: Boolean(product?.spicy),
    vegetarian: Boolean(product?.vegetarian),
    glutenFree: Boolean(product?.glutenFree),
    isNew: Boolean(product?.isNew),
  });
  const [modifierGroups, setModifierGroups] = useState<ProductModifierGroup[]>(
    product?.modifierGroups ?? [],
  );
  const [recipeIngredients, setRecipeIngredients] = useState<RecipeIngredientInput[]>(
    (product?.recipeIngredients ?? []).map((r) => ({
      inventoryItemId: r.inventoryItemId,
      quantity: Number(r.quantity),
    })),
  );
  const [autoDisableOnOutOfStock, setAutoDisableOnOutOfStock] = useState<boolean>(
    Boolean(product?.autoDisableOnOutOfStock),
  );
  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateProductRequest) => {
      if (!product) {
        throw new Error("No hay producto seleccionado.");
      }
      return api.put<ProductResponse>(endpoints.products.update(product.id), payload);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all(true) });
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all() });
      toast.success(`Producto "${updated.name}" actualizado.`);
      onOpenChange(false);
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "No se pudo actualizar el producto.";
      toast.error(message);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const description = String(formData.get("description") ?? "").trim();
    const nameEn = String(formData.get("nameEn") ?? "").trim();
    const descriptionEn = String(formData.get("descriptionEn") ?? "").trim();
    const originalTrim = media.originalPrice.trim();

    updateMutation.mutate({
      name: String(formData.get("name") ?? ""),
      description: description === "" ? undefined : description,
      price: Number(priceStr || formData.get("price")),
      categoryId: categoryId === NO_CATEGORY ? undefined : categoryId,
      // Mandamos "" cuando el usuario quita la foto para que el backend la limpie
      imageUrl: media.imageUrl.trim(),
      originalPrice: originalTrim === "" ? null : Number(originalTrim),
      featured: media.featured,
      spicy: media.spicy,
      vegetarian: media.vegetarian,
      glutenFree: media.glutenFree,
      isNew: media.isNew,
      modifierGroups,
      nameEn,
      descriptionEn,
      recipeIngredients,
      autoDisableOnOutOfStock,
    });
  }

  const apiError = updateMutation.error instanceof ApiError ? updateMutation.error : null;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);

  return (
    <Dialog
      open={product !== null}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) {
          updateMutation.reset();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Editar producto</DialogTitle>
          <DialogDescription>
            Actualiza datos, sube su foto real, configura precio en oferta o insignias del Menú QR.
          </DialogDescription>
        </DialogHeader>
        {product && (
          <form key={product.id} onSubmit={handleSubmit} className="flex flex-col gap-4">
            {apiError && !hasFieldErrors && (
              <Alert variant="destructive">
                <AlertTitle>No se pudo actualizar el producto</AlertTitle>
                <AlertDescription>{apiError.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-product-name">Nombre</Label>
              <Input
                id="edit-product-name"
                name="name"
                required
                maxLength={160}
                defaultValue={product.name}
                disabled={updateMutation.isPending}
              />
              <FieldError error={apiError} field="name" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-product-description">Descripción (opcional)</Label>
              <Textarea
                id="edit-product-description"
                name="description"
                rows={2}
                defaultValue={product.description ?? ""}
                disabled={updateMutation.isPending}
              />
              <FieldError error={apiError} field="description" />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-product-price">Precio de venta (MXN)</Label>
                <Input
                  id="edit-product-price"
                  name="price"
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  disabled={updateMutation.isPending}
                  className="font-mono font-bold"
                />
                <FieldError error={apiError} field="price" />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-product-category">Categoría (opcional)</Label>
                <Select
                  value={categoryId}
                  onValueChange={setCategoryId}
                  disabled={updateMutation.isPending}
                >
                  <SelectTrigger id="edit-product-category" className="w-full">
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
              disabled={updateMutation.isPending}
              onChange={(patch) => setMedia((prev) => ({ ...prev, ...patch }))}
            />

            <ProductModifiersEditor
              groups={modifierGroups}
              disabled={updateMutation.isPending}
              onChange={setModifierGroups}
            />

            <ProductRecipeEditor
              value={recipeIngredients}
              onChange={setRecipeIngredients}
              autoDisableOnOutOfStock={autoDisableOnOutOfStock}
              onAutoDisableChange={setAutoDisableOnOutOfStock}
              salePrice={Number(priceStr || product.price || 0)}
              disabled={updateMutation.isPending}
            />

            <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-3">
              <p className="text-xs font-bold text-foreground">🌐 Traducción al inglés (opcional · Menú bilingüe)</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="edit-product-nameEn" className="text-[11px] text-muted-foreground">Nombre (EN)</Label>
                  <Input id="edit-product-nameEn" name="nameEn" maxLength={160} defaultValue={product.nameEn ?? ""} placeholder="e.g. Al Pastor Tacos" disabled={updateMutation.isPending} className="h-9 text-xs" />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="edit-product-descriptionEn" className="text-[11px] text-muted-foreground">Descripción (EN)</Label>
                  <Input id="edit-product-descriptionEn" name="descriptionEn" defaultValue={product.descriptionEn ?? ""} placeholder="Served with pineapple and cilantro" disabled={updateMutation.isPending} className="h-9 text-xs" />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                size="lg"
                variant="brand"
                disabled={updateMutation.isPending}
                className="w-full sm:w-auto font-bold"
              >
                {updateMutation.isPending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
