package com.callejon9.catalog.domain;

import com.callejon9.shared.domain.TenantScopedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "products")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Product extends TenantScopedEntity {

    @Column(name = "category_id")
    private UUID categoryId;

    @Column(nullable = false, length = 160)
    private String name;

    @Column
    private String description;

    @Column(nullable = false)
    private BigDecimal price;

    @Column(name = "original_price")
    private BigDecimal originalPrice;

    @Column(name = "image_url", columnDefinition = "text")
    private String imageUrl;

    @Builder.Default
    @Column(nullable = false)
    private boolean featured = false;

    @Builder.Default
    @Column(nullable = false)
    private boolean spicy = false;

    @Builder.Default
    @Column(nullable = false)
    private boolean vegetarian = false;

    @Builder.Default
    @Column(name = "gluten_free", nullable = false)
    private boolean glutenFree = false;

    @Builder.Default
    @Column(name = "is_new", nullable = false)
    private boolean newItem = false;

    @Column(nullable = false)
    private boolean active;
}
