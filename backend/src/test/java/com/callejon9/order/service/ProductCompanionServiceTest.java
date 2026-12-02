package com.callejon9.order.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.callejon9.order.service.ProductCompanionService.Pair;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("UT · suele pedirse con")
class ProductCompanionServiceTest {

    private final UUID tacos = UUID.randomUUID();
    private final UUID horchata = UUID.randomUUID();
    private final UUID refresco = UUID.randomUUID();
    private final UUID flan = UUID.randomUUID();

    @Test
    @DisplayName("sugiere lo que acompana de verdad, no solo lo mas vendido")
    void ranksByLift() {
        // 100 cuentas. Tacos en 40. Horchata en 30 (20 con tacos). Refresco en 80 (32 con tacos).
        Map<UUID, List<UUID>> ranked = ProductCompanionService.rank(List.of(
                new Pair(tacos, horchata, 20, 40, 30, 100),   // conf 0.50, lift 1.67
                new Pair(tacos, refresco, 32, 40, 80, 100),   // conf 0.80, lift 1.00 -> fuera
                new Pair(tacos, flan, 4, 40, 50, 100)));      // conf 0.10 -> fuera

        assertThat(ranked.get(tacos)).containsExactly(horchata);
    }

    @Test
    @DisplayName("sin pares que cumplan, no hay sugerencias")
    void noEvidenceNoSuggestion() {
        assertThat(ProductCompanionService.rank(List.of(new Pair(tacos, flan, 3, 60, 40, 100)))).isEmpty();
    }
}
