package com.callejon9.catalog.service;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.repository.CategoryRepository;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import java.math.BigDecimal;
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
        validatePrice(price);
        validateOriginalPrice(originalPrice);
        validateCategory(categoryId);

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
}
