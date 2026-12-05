package com.callejon9.catalog.service;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.domain.ProductModifierGroup;
import com.callejon9.catalog.domain.ProductModifierOption;
import com.callejon9.catalog.domain.RecipeIngredient;
import com.callejon9.catalog.repository.CategoryRepository;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;

    public ProductService(ProductRepository productRepository, CategoryRepository categoryRepository) {
        this.productRepository = productRepository;
        this.categoryRepository = categoryRepository;
    }

    @Transactional(readOnly = true)
    public List<Product> listProducts(UUID categoryId, boolean includeInactive) {
        if (categoryId != null) {
            return includeInactive
                    ? productRepository.findByCategoryIdOrderByName(categoryId)
                    : productRepository.findByActiveTrueAndCategoryIdOrderByName(categoryId);
        }
        return includeInactive
                ? productRepository.findAllByOrderByName()
                : productRepository.findByActiveTrueOrderByName();
    }

    @Transactional
    public Product createProduct(String name, String description, BigDecimal price, UUID categoryId) {
        return createProduct(name, description, price, categoryId, null, null, false, false, false, false, false);
    }

    @Transactional
    public Product createProduct(
            String name,
            String description,
            BigDecimal price,
            UUID categoryId,
            String imageUrl,
            BigDecimal originalPrice,
            Boolean featured,
            Boolean spicy,
            Boolean vegetarian,
            Boolean glutenFree,
            Boolean isNew) {
        return createProduct(
                name, description, price, categoryId, imageUrl, originalPrice,
                featured, spicy, vegetarian, glutenFree, isNew, null, null, null);
    }

    @Transactional
    public Product createProduct(
            String name,
            String description,
            BigDecimal price,
            UUID categoryId,
            String imageUrl,
            BigDecimal originalPrice,
            Boolean featured,
            Boolean spicy,
            Boolean vegetarian,
            Boolean glutenFree,
            Boolean isNew,
            List<ProductModifierGroup> modifierGroups,
            String nameEn,
            String descriptionEn) {
        return createProduct(
                name, description, price, categoryId, imageUrl, originalPrice,
                featured, spicy, vegetarian, glutenFree, isNew, modifierGroups,
                nameEn, descriptionEn, null, false);
    }

    @Transactional
    public Product createProduct(
            String name,
            String description,
            BigDecimal price,
            UUID categoryId,
            String imageUrl,
            BigDecimal originalPrice,
            Boolean featured,
            Boolean spicy,
            Boolean vegetarian,
            Boolean glutenFree,
            Boolean isNew,
            List<ProductModifierGroup> modifierGroups,
            String nameEn,
            String descriptionEn,
            List<RecipeIngredient> recipeIngredients,
            Boolean autoDisableOnOutOfStock) {
        validatePrice(price);
        validateOriginalPrice(originalPrice);
        validateCategory(categoryId);
        List<ProductModifierGroup> sanitizedModifiers = sanitizeModifiers(modifierGroups);
        List<RecipeIngredient> sanitizedRecipe = sanitizeRecipe(recipeIngredients);

        return productRepository.save(Product.builder()
                .name(name)
                .description(description)
                .price(price)
                .originalPrice(originalPrice)
                .imageUrl(normalizeBlank(imageUrl))
                .featured(Boolean.TRUE.equals(featured))
                .spicy(Boolean.TRUE.equals(spicy))
                .vegetarian(Boolean.TRUE.equals(vegetarian))
                .glutenFree(Boolean.TRUE.equals(glutenFree))
                .newItem(Boolean.TRUE.equals(isNew))
                .modifierGroups(sanitizedModifiers)
                .nameEn(normalizeBlank(nameEn))
                .descriptionEn(normalizeBlank(descriptionEn))
                .recipeIngredients(sanitizedRecipe)
                .autoDisableOnOutOfStock(Boolean.TRUE.equals(autoDisableOnOutOfStock))
                .categoryId(categoryId)
                .active(true)
                .build());
    }

    @Transactional
    public Product updateProduct(UUID productId, String name, String description, BigDecimal price, UUID categoryId) {
        return updateProduct(productId, name, description, price, categoryId, null, null, null, null, null, null, null);
    }

    @Transactional
    public Product updateProduct(
            UUID productId,
            String name,
            String description,
            BigDecimal price,
            UUID categoryId,
            String imageUrl,
            BigDecimal originalPrice,
            Boolean featured,
            Boolean spicy,
            Boolean vegetarian,
            Boolean glutenFree,
            Boolean isNew) {
        return updateProduct(
                productId, name, description, price, categoryId, imageUrl, originalPrice,
                featured, spicy, vegetarian, glutenFree, isNew, null, null, null);
    }

    @Transactional
    public Product updateProduct(
            UUID productId,
            String name,
            String description,
            BigDecimal price,
            UUID categoryId,
            String imageUrl,
            BigDecimal originalPrice,
            Boolean featured,
            Boolean spicy,
            Boolean vegetarian,
            Boolean glutenFree,
            Boolean isNew,
            List<ProductModifierGroup> modifierGroups,
            String nameEn,
            String descriptionEn) {
        return updateProduct(
                productId, name, description, price, categoryId, imageUrl, originalPrice,
                featured, spicy, vegetarian, glutenFree, isNew, modifierGroups,
                nameEn, descriptionEn, null, null);
    }

    @Transactional
    public Product updateProduct(
            UUID productId,
            String name,
            String description,
            BigDecimal price,
            UUID categoryId,
            String imageUrl,
            BigDecimal originalPrice,
            Boolean featured,
            Boolean spicy,
            Boolean vegetarian,
            Boolean glutenFree,
            Boolean isNew,
            List<ProductModifierGroup> modifierGroups,
            String nameEn,
            String descriptionEn,
            List<RecipeIngredient> recipeIngredients,
            Boolean autoDisableOnOutOfStock) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("El producto no existe."));

        validatePrice(price);
        validateOriginalPrice(originalPrice);
        validateCategory(categoryId);

        if (productRepository.existsByNameAndIdNot(name, productId)) {
            throw new BusinessRuleException("Ya existe un producto llamado '" + name + "'.");
        }

        product.setName(name);
        product.setDescription(description);
        product.setPrice(price);
        product.setCategoryId(categoryId);
        // imageUrl "" limpia la imagen personalizada; null conserva/limpia si viene en request completo
        if (imageUrl != null) {
            product.setImageUrl(normalizeBlank(imageUrl));
        }
        product.setOriginalPrice(originalPrice);
        if (featured != null) product.setFeatured(featured);
        if (spicy != null) product.setSpicy(spicy);
        if (vegetarian != null) product.setVegetarian(vegetarian);
        if (glutenFree != null) product.setGlutenFree(glutenFree);
        if (isNew != null) product.setNewItem(isNew);
        if (modifierGroups != null) {
            product.setModifierGroups(sanitizeModifiers(modifierGroups));
        }
        if (nameEn != null) {
            product.setNameEn(normalizeBlank(nameEn));
        }
        if (descriptionEn != null) {
            product.setDescriptionEn(normalizeBlank(descriptionEn));
        }
        if (recipeIngredients != null) {
            product.setRecipeIngredients(sanitizeRecipe(recipeIngredients));
        }
        if (autoDisableOnOutOfStock != null) {
            product.setAutoDisableOnOutOfStock(autoDisableOnOutOfStock);
        }

        return productRepository.save(product);
    }

    @Transactional
    public Product setActive(UUID productId, boolean active) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("El producto no existe."));

        product.setActive(active);
        return productRepository.save(product);
    }

    private void validatePrice(BigDecimal price) {
        if (price != null && price.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessRuleException("El precio no puede ser negativo.");
        }
    }

    private void validateOriginalPrice(BigDecimal originalPrice) {
        if (originalPrice != null && originalPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw new BusinessRuleException("El precio anterior no puede ser negativo.");
        }
    }

    private void validateCategory(UUID categoryId) {
        if (categoryId != null && !categoryRepository.existsById(categoryId)) {
            throw new BusinessRuleException("La categoria especificada no existe.");
        }
    }

    private String normalizeBlank(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private List<ProductModifierGroup> sanitizeModifiers(List<ProductModifierGroup> groups) {
        if (groups == null || groups.isEmpty()) {
            return List.of();
        }
        List<ProductModifierGroup> clean = new ArrayList<>();
        for (ProductModifierGroup group : groups) {
            if (group == null || group.name() == null || group.name().isBlank()) {
                continue;
            }
            List<ProductModifierOption> cleanOptions = new ArrayList<>();
            if (group.options() != null) {
                for (ProductModifierOption opt : group.options()) {
                    if (opt == null || opt.name() == null || opt.name().isBlank()) {
                        continue;
                    }
                    BigDecimal delta = opt.priceDelta() != null ? opt.priceDelta() : BigDecimal.ZERO;
                    if (delta.compareTo(BigDecimal.ZERO) < 0) {
                        throw new BusinessRuleException("El costo adicional de un modificador no puede ser negativo.");
                    }
                    String optId = (opt.id() != null && !opt.id().isBlank())
                            ? opt.id().trim()
                            : UUID.randomUUID().toString();
                    cleanOptions.add(new ProductModifierOption(
                            optId,
                            opt.name().trim(),
                            normalizeBlank(opt.nameEn()),
                            delta.setScale(2, RoundingMode.HALF_UP)));
                }
            }
            if (cleanOptions.isEmpty()) {
                continue;
            }
            String groupId = (group.id() != null && !group.id().isBlank())
                    ? group.id().trim()
                    : UUID.randomUUID().toString();
            Integer maxSelect = group.multiSelect() && group.maxSelect() != null && group.maxSelect() > 0
                    ? group.maxSelect()
                    : null;
            clean.add(new ProductModifierGroup(
                    groupId,
                    group.name().trim(),
                    normalizeBlank(group.nameEn()),
                    group.required(),
                    group.multiSelect(),
                    maxSelect,
                    List.copyOf(cleanOptions)));
        }
        return List.copyOf(clean);
    }

    private List<RecipeIngredient> sanitizeRecipe(List<RecipeIngredient> raw) {
        if (raw == null || raw.isEmpty()) {
            return List.of();
        }
        java.util.Map<UUID, BigDecimal> merged = new java.util.LinkedHashMap<>();
        for (RecipeIngredient ing : raw) {
            if (ing == null || ing.inventoryItemId() == null || ing.quantity() == null) {
                continue;
            }
            if (ing.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new BusinessRuleException("La cantidad de cada ingrediente en la receta debe ser mayor a cero.");
            }
            merged.merge(ing.inventoryItemId(), ing.quantity().setScale(3, RoundingMode.HALF_UP), BigDecimal::add);
        }
        return merged.entrySet().stream()
                .map(e -> new RecipeIngredient(e.getKey(), e.getValue()))
                .toList();
    }
}
