package com.callejon9.catalog.service;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.domain.RecipeIngredient;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.inventory.domain.InventoryItem;
import com.callejon9.inventory.domain.InventoryMovementType;
import com.callejon9.inventory.repository.InventoryItemRepository;
import com.callejon9.inventory.service.InventoryMovementService;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RecipeServiceTest {

    @Mock private InventoryItemRepository inventoryItemRepository;
    @Mock private InventoryMovementService inventoryMovementService;
    @Mock private ProductRepository productRepository;
    @Mock private TenantRepository tenantRepository;

    private RecipeService recipeService;

    @BeforeEach
    void setUp() {
        recipeService = new RecipeService(
                inventoryItemRepository,
                inventoryMovementService,
                productRepository,
                tenantRepository);
    }

    @Test
    @DisplayName("Calcula costo real, margen bruto y detecta Auto-Agotado (86'd) cuando falta stock")
    void evaluate_ComputesCostMarginAndSoldOut() {
        UUID beefId = UUID.randomUUID();
        UUID bunId = UUID.randomUUID();

        InventoryItem beef = InventoryItem.builder()
                .name("Carne Angus")
                .unit("kg")
                .stock(new BigDecimal("0.05")) // insuficiente para 0.150 kg
                .unitCost(new BigDecimal("200.00"))
                .active(true)
                .build();
        beef.setId(beefId);

        InventoryItem bun = InventoryItem.builder()
                .name("Pan Brioche")
                .unit("pz")
                .stock(new BigDecimal("20"))
                .unitCost(new BigDecimal("10.00"))
                .active(true)
                .build();
        bun.setId(bunId);

        Product burger = Product.builder()
                .name("Burger Especial")
                .price(new BigDecimal("160.00"))
                .autoDisableOnOutOfStock(true)
                .recipeIngredients(List.of(
                        new RecipeIngredient(beefId, new BigDecimal("0.150")),
                        new RecipeIngredient(bunId, new BigDecimal("1"))))
                .build();

        // Costo = (200 * 0.15) + (10 * 1) = 30 + 10 = 40.00 -> Margen = (160 - 40)/160 = 75.0%
        RecipeService.RecipeEvaluation eval = recipeService.evaluate(burger, Map.of(beefId, beef, bunId, bun));

        assertThat(eval.recipeCost()).isEqualByComparingTo("40.00");
        assertThat(eval.grossMarginPercent()).isEqualByComparingTo("75.0");
        assertThat(eval.soldOut()).isTrue();
    }

    @Test
    @DisplayName("Descuenta insumos automáticamente al vender cuando autoDeductInventory está activo")
    void deductForSoldItems_RegistersOutMovements() {
        UUID tenantId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        UUID meatId = UUID.randomUUID();
        UUID cashierId = UUID.randomUUID();

        Tenant tenant = Tenant.builder().autoDeductInventory(true).build();
        tenant.setId(tenantId);
        when(tenantRepository.findById(tenantId)).thenReturn(Optional.of(tenant));

        Product product = Product.builder()
                .name("Taco")
                .price(new BigDecimal("35.00"))
                .recipeIngredients(List.of(new RecipeIngredient(meatId, new BigDecimal("0.100"))))
                .build();
        product.setId(productId);
        when(productRepository.findById(productId)).thenReturn(Optional.of(product));

        InventoryItem meat = InventoryItem.builder().name("Pastor").active(true).build();
        meat.setId(meatId);
        when(inventoryItemRepository.findById(meatId)).thenReturn(Optional.of(meat));

        recipeService.deductForSoldItems(tenantId, "TCK-100", Map.of(productId, 3), cashierId);

        verify(inventoryMovementService).register(
                eq(meatId),
                eq(InventoryMovementType.OUT),
                eq(new BigDecimal("0.300")),
                eq(null),
                eq("Venta TCK-100 (descuento por receta)"),
                eq(cashierId));
    }

    @Test
    @DisplayName("No descuenta inventario cuando autoDeductInventory está desactivado")
    void deductForSoldItems_SkipsWhenDisabled() {
        UUID tenantId = UUID.randomUUID();
        Tenant tenant = Tenant.builder().autoDeductInventory(false).build();
        tenant.setId(tenantId);
        when(tenantRepository.findById(tenantId)).thenReturn(Optional.of(tenant));

        recipeService.deductForSoldItems(tenantId, "TCK-101", Map.of(UUID.randomUUID(), 2), null);

        verify(inventoryMovementService, never()).register(any(), any(), any(), any(), any(), any());
    }
}
