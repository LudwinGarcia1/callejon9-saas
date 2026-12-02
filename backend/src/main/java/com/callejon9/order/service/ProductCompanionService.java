package com.callejon9.order.service;

import com.callejon9.order.repository.OrderItemRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * "Suele pedirse con": que platillos aparecen juntos en las cuentas cobradas
 * del restaurante. Son reglas de asociacion calculadas en nuestro servidor con
 * los pedidos reales (RLS); nada sale a servicios externos y nada se inventa:
 * sin datos suficientes, no hay sugerencia.
 *
 * <p>Para cada platillo A se sugiere B solo si:
 * <ul>
 *   <li>aparecieron juntos en al menos {@link #MIN_TOGETHER} cuentas;</li>
 *   <li>al menos {@link #MIN_CONFIDENCE} de las cuentas con A tambien llevan B;</li>
 *   <li>el "lift" supera {@link #MIN_LIFT}: B acompana a A mas de lo que se
 *       pediria por si solo, asi que no se sugiere siempre lo mas vendido.</li>
 * </ul>
 * Se guarda {@link #CACHE_TTL} por restaurante: el menu QR se abre muchas veces.
 */
@Service
public class ProductCompanionService {

    static final Duration WINDOW = Duration.ofDays(60);
    static final long MIN_TOGETHER = 3;
    static final double MIN_CONFIDENCE = 0.15;
    static final double MIN_LIFT = 1.1;
    static final int MAX_COMPANIONS = 3;
    static final Duration CACHE_TTL = Duration.ofMinutes(10);

    private record Cached(Instant expiresAt, Map<UUID, List<UUID>> companions) {
    }

    record Pair(UUID a, UUID b, long together, long withA, long withB, long total) {
        double confidence() {
            return (double) together / withA;
        }

        double lift() {
            return confidence() / ((double) withB / total);
        }
    }

    private final OrderItemRepository orderItemRepository;
    private final Clock clock;
    private final Map<UUID, Cached> cache = new ConcurrentHashMap<>();

    @Autowired
    public ProductCompanionService(OrderItemRepository orderItemRepository) {
        this(orderItemRepository, Clock.systemUTC());
    }

    ProductCompanionService(OrderItemRepository orderItemRepository, Clock clock) {
        this.orderItemRepository = orderItemRepository;
        this.clock = clock;
    }

    /**
     * Debe llamarse dentro de la transaccion del restaurante {@code tenantId}.
     * Solo devuelve productos de {@code activeIds}.
     */
    public Map<UUID, List<UUID>> companions(UUID tenantId, Set<UUID> activeIds) {
        Instant now = clock.instant();
        Cached cached = cache.get(tenantId);
        Map<UUID, List<UUID>> all;
        if (cached != null && cached.expiresAt().isAfter(now)) {
            all = cached.companions();
        } else {
            List<Pair> pairs = orderItemRepository.coOrderedPairs(now.minus(WINDOW), MIN_TOGETHER).stream()
                    .map(row -> new Pair((UUID) row[0], (UUID) row[1], number(row[2]), number(row[3]),
                            number(row[4]), number(row[5])))
                    .toList();
            all = rank(pairs);
            cache.put(tenantId, new Cached(now.plus(CACHE_TTL), all));
        }
        Map<UUID, List<UUID>> visible = new LinkedHashMap<>();
        all.forEach((product, list) -> {
            if (activeIds.contains(product)) {
                List<UUID> active = list.stream().filter(activeIds::contains).limit(MAX_COMPANIONS).toList();
                if (!active.isEmpty()) {
                    visible.put(product, active);
                }
            }
        });
        return visible;
    }

    static Map<UUID, List<UUID>> rank(List<Pair> pairs) {
        Map<UUID, List<Pair>> byProduct = new HashMap<>();
        for (Pair pair : pairs) {
            if (pair.withA() > 0 && pair.total() > 0 && pair.withB() > 0
                    && pair.confidence() >= MIN_CONFIDENCE && pair.lift() >= MIN_LIFT) {
                byProduct.computeIfAbsent(pair.a(), key -> new ArrayList<>()).add(pair);
            }
        }
        Map<UUID, List<UUID>> ranked = new HashMap<>();
        byProduct.forEach((product, list) -> ranked.put(product, list.stream()
                .sorted(Comparator.comparingDouble(Pair::lift).reversed()
                        .thenComparing(Comparator.comparingLong(Pair::together).reversed()))
                // Se guardan de mas por si alguno se da de baja despues.
                .limit(MAX_COMPANIONS * 2L)
                .map(Pair::b)
                .toList()));
        return ranked;
    }

    private static long number(Object value) {
        return ((Number) value).longValue();
    }
}
