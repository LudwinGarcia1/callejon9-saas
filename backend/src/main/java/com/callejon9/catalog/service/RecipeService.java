package com.callejon9.catalog.service;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.domain.RecipeIngredient;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.catalog.web.dto.RecipeIngredientView;
import com.callejon9.inventory.domain.InventoryItem;
import com.callejon9.inventory.domain.InventoryMovementType;
import com.callejon9.inventory.repository.InventoryItemRepository;
import com.callejon9.inventory.service.InventoryMovementService;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Motor de Recetas / Escandallo:
 * - Calcula costo real y margen bruto por platillo a partir del costo unitario de insumos.
 * - Evalua disponibilidad 86'd (soldOut) cuando falta stock de un insumo clave.
 * - Descuenta inventario automaticamente al cerrarse una venta (total o parcial).
 */
@Service
public class RecipeService {

    private static final Logger log = LoggerFactory.getLogger(RecipeService.class);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    public record RecipeEvaluation(
            List<RecipeIngredientView> ingredients,
            BigDecimal recipeCost,
            BigDecimal grossMarginPercent,
            boolean soldOut) {
        public static final RecipeEvaluation EMPTY =
                new RecipeEvaluation(List.of(), BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), null, false);
    }

    private final InventoryItemRepository inventoryItemRepository;
    private final InventoryMovementService inventoryMovementService;
    private final ProductRepository productRepository;
    private final TenantRepository tenantRepository;

    public RecipeService(
            InventoryItemRepository inventoryItemRepository,
            InventoryMovementService inventoryMovementService,
            ProductRepository productRepository,
            TenantRepository tenantRepository) {
        this.inventoryItemRepository = inventoryItemRepository;
        this.inventoryMovementService = inventoryMovementService;
        this.productRepository = productRepository;
        this.tenantRepository = tenantRepository;
    }

    @Transactional(readOnly = true)
    public Map<UUID, InventoryItem> loadInventoryMap() {
        Map<UUID, InventoryItem> map = new HashMap<>();
        for (InventoryItem item : inventoryItemRepository.findAll()) {
            map.put(item.getId(), item);
        }
        return map;
    }

    public RecipeEvaluation evaluate(Product product, Map<UUID, InventoryItem> inventoryById) {
        List<RecipeIngredient> recipe = product.getRecipeIngredients();
        if (recipe == null || recipe.isEmpty()) {
            return RecipeEvaluation.EMPTY;
        }

        List<RecipeIngredientView> views = new ArrayList<>(recipe.size());
        BigDecimal totalCost = BigDecimal.ZERO;
        boolean missingStock = false;

        for (RecipeIngredient ing : recipe) {
            if (ing == null || ing.inventoryItemId() == null || ing.quantity() == null || ing.quantity().signum() <= 0) {
                continue;
            }
            InventoryItem item = inventoryById.get(ing.inventoryItemId());
            if (item == null || !item.isActive()) {
                missingStock = true;
                views.add(new RecipeIngredientView(
                        ing.inventoryItemId(),
                        "Insumo no disponible",
                        "",
                        ing.quantity(),
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        BigDecimal.ZERO));
                continue;
            }
            BigDecimal unitCost = item.getUnitCost() != null ? item.getUnitCost() : BigDecimal.ZERO;
            BigDecimal lineCost = unitCost.multiply(ing.quantity()).setScale(2, RoundingMode.HALF_UP);
            totalCost = totalCost.add(lineCost);
            BigDecimal available = item.getStock() != null ? item.getStock() : BigDecimal.ZERO;
            if (available.compareTo(ing.quantity()) < 0) {
                missingStock = true;
            }
            views.add(new RecipeIngredientView(
                    item.getId(),
                    item.getName(),
                    item.getUnit(),
                    ing.quantity(),
                    unitCost.setScale(2, RoundingMode.HALF_UP),
                    lineCost,
                    available));
        }

        if (views.isEmpty()) {
            return RecipeEvaluation.EMPTY;
        }

        BigDecimal scaledCost = totalCost.setScale(2, RoundingMode.HALF_UP);
        BigDecimal marginPercent = null;
        if (product.getPrice() != null && product.getPrice().signum() > 0) {
            marginPercent = product.getPrice()
                    .subtract(scaledCost)
                    .multiply(HUNDRED)
                    .divide(product.getPrice(), 1, RoundingMode.HALF_UP);
        }

        boolean soldOut = product.isAutoDisableOnOutOfStock() && missingStock;
        return new RecipeEvaluation(List.copyOf(views), scaledCost, marginPercent, soldOut);
    }

    /**
     * Descuenta automaticamente los insumos de inventario correspondientes a las
     * unidades vendidas de cada platillo, solo si el tenant tiene activo
     * {@code autoDeductInventory}. Nunca interrumpe el cobro si un insumo fue dado de baja.
     */
    @Transactional
    public void deductForSoldItems(UUID tenantId, String ticketFolio, Map<UUID, Integer> soldQtyByProductId, UUID userId) {
        if (tenantId == null || soldQtyByProductId == null || soldQtyByProductId.isEmpty()) {
            return;
        }
        boolean enabled = tenantRepository.findById(tenantId)
                .map(Tenant::isAutoDeductInventory)
                .orElse(true);
        if (!enabled) {
            return;
        }

        Map<UUID, BigDecimal> totalByInventoryItem = new LinkedHashMap<>();
        for (var entry : soldQtyByProductId.entrySet()) {
            UUID productId = entry.getKey();
            Integer soldQty = entry.getValue();
            if (productId == null || soldQty == null || soldQty <= 0) {
                continue;
            }
            Product product = productRepository.findById(productId).orElse(null);
            if (product == null || product.getRecipeIngredients() == null || product.getRecipeIngredients().isEmpty()) {
                continue;
            }
            BigDecimal multiplier = BigDecimal.valueOf(soldQty);
            for (RecipeIngredient ing : product.getRecipeIngredients()) {
                if (ing == null || ing.inventoryItemId() == null || ing.quantity() == null || ing.quantity().signum() <= 0) {
                    continue;
                }
                BigDecimal consume = ing.quantity().multiply(multiplier);
                totalByInventoryItem.merge(ing.inventoryItemId(), consume, BigDecimal::add);
            }
        }

        if (totalByInventoryItem.isEmpty()) {
            return;
        }

        String reason = "Venta " + ticketFolio + " (descuento por receta)";
        for (var entry : totalByInventoryItem.entrySet()) {
            UUID itemId = entry.getKey();
            BigDecimal qty = entry.getValue();
            try {
                InventoryItem item = inventoryItemRepository.findById(itemId).orElse(null);
                if (item == null || !item.isActive()) {
                    continue;
                }
                inventoryMovementService.register(itemId, InventoryMovementType.OUT, qty, null, reason, userId);
            } catch (Exception ex) {
                log.warn("No se pudo descontar insumo {} para ticket {}: {}", itemId, ticketFolio, ex.getMessage());
            }
        }
    }
}
