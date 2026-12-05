package com.callejon9.catalog.domain;

import com.callejon9.shared.domain.TenantScopedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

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

    /** Grupos de modificadores/extras con costo adicional en formato JSONB. */
    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "modifier_groups_json", nullable = false, columnDefinition = "jsonb")
    private List<ProductModifierGroup> modifierGroups = List.of();

    /** Traduccion opcional al ingles para menus bilingues (ES / EN). */
    @Column(name = "name_en", length = 160)
    private String nameEn;

    @Column(name = "description_en", columnDefinition = "text")
    private String descriptionEn;

    /** Receta / escandallo ligada a insumos de inventario para costo y descuento automatico. */
    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "recipe_ingredients_json", nullable = false, columnDefinition = "jsonb")
    private List<RecipeIngredient> recipeIngredients = List.of();

    /** Si es true, marca automaticamente el platillo como Agotado (86'd) cuando falta un insumo clave. */
    @Builder.Default
    @Column(name = "auto_disable_on_out_of_stock", nullable = false)
    private boolean autoDisableOnOutOfStock = false;

    @Column(nullable = false)
    private boolean active;
}
