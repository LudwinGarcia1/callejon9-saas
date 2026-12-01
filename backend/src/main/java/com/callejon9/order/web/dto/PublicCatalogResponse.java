package com.callejon9.order.web.dto;

import com.callejon9.catalog.web.dto.CategoryResponse;
import com.callejon9.catalog.web.dto.ProductResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Menu del restaurante para el QR de la mesa. {@code popularProductIds} son
 * los productos mas vendidos de los ultimos dias, el mas vendido primero; el
 * menu los marca como «Popular». Vacio si el restaurante aun no tiene ventas.
 */
public record PublicCatalogResponse(
        String restaurantName,
        String slug,
        List<CategoryResponse> categories,
        List<ProductResponse> products,
        List<UUID> popularProductIds,
        /**
         * "Suele pedirse con": por producto, otros que aparecen juntos en cuentas
         * cobradas reales (ProductCompanionService). Sin datos suficientes, no
         * hay entrada.
         */
        Map<UUID, List<UUID>> frequentlyOrderedWith) {
}
