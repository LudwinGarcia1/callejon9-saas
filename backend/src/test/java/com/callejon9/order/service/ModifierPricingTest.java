package com.callejon9.order.service;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.domain.ProductModifierGroup;
import com.callejon9.catalog.domain.ProductModifierOption;
import com.callejon9.shared.error.BusinessRuleException;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ModifierPricingTest {

    private Product burgerWithModifiers() {
        ProductModifierGroup cooking = new ProductModifierGroup(
                "grp-term",
                "Término de carne",
                "Meat temperature",
                true,
                false,
                1,
                List.of(
                        new ProductModifierOption("opt-med", "Término medio", "Medium", BigDecimal.ZERO),
                        new ProductModifierOption("opt-well", "Bien cocido", "Well done", BigDecimal.ZERO)));

        ProductModifierGroup extras = new ProductModifierGroup(
                "grp-ext",
                "Extras",
                "Add-ons",
                false,
                true,
                2,
                List.of(
                        new ProductModifierOption("opt-bacon", "Tocino extra", "Extra bacon", new BigDecimal("25.00")),
                        new ProductModifierOption("opt-guac", "Guacamole", "Guacamole", new BigDecimal("30.00")),
                        new ProductModifierOption("opt-cheese", "Queso doble", "Double cheese", new BigDecimal("20.00"))));

        return Product.builder()
                .name("Hamburguesa de la Casa")
                .price(new BigDecimal("180.00"))
                .modifierGroups(List.of(cooking, extras))
                .build();
    }

    @Test
    @DisplayName("Suma precios extra autoritativos y descarta IDs inexistentes")
    void resolve_ComputesAuthoritativeExtraPrice() {
        Product product = burgerWithModifiers();

        ModifierPricing.ResolvedModifiers result = ModifierPricing.resolve(
                product, List.of("opt-med", "opt-bacon", "opt-guac", "opt-spoofed"));

        assertThat(result.extraUnitPrice()).isEqualByComparingTo("55.00");
        assertThat(result.modifiers()).hasSize(3);
        assertThat(result.modifiers().get(1).optionName()).isEqualTo("Tocino extra");
        assertThat(result.modifiers().get(2).priceDelta()).isEqualByComparingTo("30.00");
    }

    @Test
    @DisplayName("Rechaza cuando falta un grupo obligatorio")
    void resolve_RejectsMissingRequiredGroup() {
        Product product = burgerWithModifiers();

        assertThatThrownBy(() -> ModifierPricing.resolve(product, List.of("opt-bacon")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Término de carne");
    }

    @Test
    @DisplayName("Rechaza más de una opción en grupo de selección única")
    void resolve_RejectsMultipleInSingleSelectGroup() {
        Product product = burgerWithModifiers();

        assertThatThrownBy(() -> ModifierPricing.resolve(product, List.of("opt-med", "opt-well")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Solo puedes elegir una opción");
    }

    @Test
    @DisplayName("Rechaza cuando excede el límite maxSelect en grupo múltiple")
    void resolve_RejectsExceedingMaxSelect() {
        Product product = burgerWithModifiers();

        assertThatThrownBy(() -> ModifierPricing.resolve(
                product, List.of("opt-med", "opt-bacon", "opt-guac", "opt-cheese")))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Máximo 2 opciones");
    }
}
