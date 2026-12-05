package com.callejon9.catalog.web;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.service.ProductService;
import com.callejon9.catalog.service.RecipeService;
import com.callejon9.catalog.web.dto.CreateProductRequest;
import com.callejon9.catalog.web.dto.ProductResponse;
import com.callejon9.catalog.web.dto.UpdateProductRequest;
import com.callejon9.catalog.web.dto.UpdateProductStatusRequest;
import com.callejon9.inventory.domain.InventoryItem;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductService productService;
    private final RecipeService recipeService;

    public ProductController(ProductService productService, RecipeService recipeService) {
        this.productService = productService;
        this.recipeService = recipeService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','WAITER','KITCHEN','CASHIER')")
    public List<ProductResponse> list(
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false, defaultValue = "false") boolean includeInactive) {
        List<Product> products = productService.listProducts(categoryId, includeInactive);
        Map<UUID, InventoryItem> inventoryById = recipeService.loadInventoryMap();
        return products.stream()
                .map(p -> ProductResponse.from(p, recipeService.evaluate(p, inventoryById)))
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public ProductResponse create(@Valid @RequestBody CreateProductRequest request) {
        Product saved = productService.createProduct(
                request.name(),
                request.description(),
                request.price(),
                request.categoryId(),
                request.imageUrl(),
                request.originalPrice(),
                request.featured(),
                request.spicy(),
                request.vegetarian(),
                request.glutenFree(),
                request.isNew(),
                request.modifierGroups(),
                request.nameEn(),
                request.descriptionEn(),
                request.recipeIngredients(),
                request.autoDisableOnOutOfStock());
        return ProductResponse.from(saved, recipeService.evaluate(saved, recipeService.loadInventoryMap()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ProductResponse update(@PathVariable UUID id, @Valid @RequestBody UpdateProductRequest request) {
        Product saved = productService.updateProduct(
                id,
                request.name(),
                request.description(),
                request.price(),
                request.categoryId(),
                request.imageUrl(),
                request.originalPrice(),
                request.featured(),
                request.spicy(),
                request.vegetarian(),
                request.glutenFree(),
                request.isNew(),
                request.modifierGroups(),
                request.nameEn(),
                request.descriptionEn(),
                request.recipeIngredients(),
                request.autoDisableOnOutOfStock());
        return ProductResponse.from(saved, recipeService.evaluate(saved, recipeService.loadInventoryMap()));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ProductResponse patch(@PathVariable UUID id, @Valid @RequestBody UpdateProductStatusRequest request) {
        Product saved = productService.setActive(id, request.active());
        return ProductResponse.from(saved, recipeService.evaluate(saved, recipeService.loadInventoryMap()));
    }
}
