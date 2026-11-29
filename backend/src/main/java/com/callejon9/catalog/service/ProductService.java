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

    /**
     * Lista el catalogo. Por defecto solo devuelve productos activos: es lo
     * que necesitan el selector del mesero y cualquier consumidor que no
     * pida explicitamente lo contrario. La pantalla de administracion pasa
     * {@code includeInactive = true} para poder ver (y reactivar) los
     * productos dados de baja, que de otro modo quedarian atrapados sin
     * forma de deshacerse.
     */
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
    public Product createProduct(String name, String description, BigDecimal price,
                                  UUID categoryId, Boolean vegetarian, Boolean spicy) {
        validatePrice(price);
        validateCategory(categoryId);

        return productRepository.save(Product.builder()
                .name(name)
                .description(description)
                .price(price)
                .categoryId(categoryId)
                .active(true)
                .vegetarian(Boolean.TRUE.equals(vegetarian))
                .spicy(Boolean.TRUE.equals(spicy))
                .build());
    }

    /**
     * Corrige nombre, descripcion, precio, categoria o las marcas
     * «Vegetariano» y «Picante» de un producto ya creado. Una marca sin valor
     * se conserva, para que un cliente que no la conoce no la borre. El precio nuevo NUNCA toca las ordenes existentes: cada linea
     * de orden guarda su propia copia del precio al momento de agregarse
     * ({@code OrderService.toOrderItem}), asi que este cambio solo afecta a
     * las ordenes que se abran de aqui en adelante.
     */
    @Transactional
    public Product updateProduct(UUID productId, String name, String description,
                                  BigDecimal price, UUID categoryId, Boolean vegetarian, Boolean spicy) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("El producto no existe."));

        validatePrice(price);
        validateCategory(categoryId);

        if (productRepository.existsByNameAndIdNot(name, productId)) {
            throw new BusinessRuleException(
                    "Ya existe un producto llamado '" + name + "'.");
        }

        product.setName(name);
        product.setDescription(description);
        product.setPrice(price);
        product.setCategoryId(categoryId);
        if (vegetarian != null) {
            product.setVegetarian(vegetarian);
        }
        if (spicy != null) {
            product.setSpicy(spicy);
        }
        return productRepository.save(product);
    }

    /**
     * Da de alta o de baja un producto. La baja es siempre logica (active =
     * false): el producto queda referenciado por las lineas de las ordenes
     * que ya lo incluyeron, y borrarlo perderia esa atribucion. Un producto
     * dado de baja solo desaparece del catalogo ({@link #listProducts});
     * las ordenes que ya lo tienen no se ven afectadas.
     */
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

    private void validateCategory(UUID categoryId) {
        if (categoryId != null && !categoryRepository.existsById(categoryId)) {
            throw new BusinessRuleException("La categoria especificada no existe.");
        }
    }
}
