package com.callejon9.order.service;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.domain.ProductModifierGroup;
import com.callejon9.catalog.domain.ProductModifierOption;
import com.callejon9.order.domain.OrderItemModifier;
import com.callejon9.shared.error.BusinessRuleException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Valida modificadores/extras elegidos contra el catalogo autoritativo del
 * producto y calcula el precio unitario efectivo. El cliente nunca dicta precios.
 */
public final class ModifierPricing {

    private ModifierPricing() {
    }

    public record ResolvedModifiers(List<OrderItemModifier> modifiers, BigDecimal extraUnitPrice) {
    }

    public static ResolvedModifiers resolve(Product product, List<String> selectedOptionIds) {
        List<ProductModifierGroup> groups = product.getModifierGroups();
        Set<String> requested = new LinkedHashSet<>();
        if (selectedOptionIds != null) {
            for (String raw : selectedOptionIds) {
                if (raw != null && !raw.isBlank()) {
                    requested.add(raw.trim());
                }
            }
        }

        if (groups == null || groups.isEmpty()) {
            return new ResolvedModifiers(List.of(), BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        }

        List<OrderItemModifier> resolved = new ArrayList<>();
        BigDecimal delta = BigDecimal.ZERO;

        for (ProductModifierGroup group : groups) {
            List<ProductModifierOption> options = group.options() != null ? group.options() : List.of();
            List<ProductModifierOption> picked = options.stream()
                    .filter(opt -> opt.id() != null && requested.contains(opt.id()))
                    .toList();

            if (group.required() && picked.isEmpty()) {
                throw new BusinessRuleException(
                        "Debes elegir al menos una opción en '" + group.name() + "' para " + product.getName() + ".");
            }
            if (!group.multiSelect() && picked.size() > 1) {
                throw new BusinessRuleException(
                        "Solo puedes elegir una opción en '" + group.name() + "' para " + product.getName() + ".");
            }
            if (group.multiSelect() && group.maxSelect() != null && group.maxSelect() > 0 && picked.size() > group.maxSelect()) {
                throw new BusinessRuleException(
                        "Máximo " + group.maxSelect() + " opciones en '" + group.name() + "' para " + product.getName() + ".");
            }

            for (ProductModifierOption opt : picked) {
                BigDecimal optDelta = opt.priceDelta() != null ? opt.priceDelta() : BigDecimal.ZERO;
                if (optDelta.compareTo(BigDecimal.ZERO) < 0) {
                    optDelta = BigDecimal.ZERO;
                }
                resolved.add(new OrderItemModifier(group.name(), opt.name(), optDelta.setScale(2, RoundingMode.HALF_UP)));
                delta = delta.add(optDelta);
            }
        }

        return new ResolvedModifiers(List.copyOf(resolved), delta.setScale(2, RoundingMode.HALF_UP));
    }
}
