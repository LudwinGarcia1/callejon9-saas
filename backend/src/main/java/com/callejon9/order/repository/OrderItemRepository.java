package com.callejon9.order.repository;

import com.callejon9.order.domain.OrderItem;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderItemRepository extends JpaRepository<OrderItem, UUID> {

    List<OrderItem> findByOrderIdOrderByOrderedAt(UUID orderId);

    /**
     * Productos con mas unidades cobradas desde {@code from}, de mas a menos.
     * Cuenta solo ventas completadas, el mismo universo que el reporte de
     * productos mas vendidos. Corre dentro del tenant de la transaccion: RLS
     * acota ventas y lineas a ese restaurante.
     */
    @Query("""
            select oi.productId
            from com.callejon9.sale.domain.Sale s
            join OrderItem oi on oi.orderId = s.orderId
            where s.status = com.callejon9.sale.domain.SaleStatus.COMPLETED
              and s.createdAt >= :from
              and oi.productId is not null
            group by oi.productId
            order by sum(oi.quantity) desc, oi.productId
            """)
    List<UUID> bestSellingProductIds(@Param("from") Instant from, Pageable pageable);

    /**
     * Historial de preparacion por producto desde {@code since}: cuantos
     * platillos y el percentil 75 de segundos entre que la cocina los recibio
     * y quedaron listos. Cada fila: product_id, muestras, p75_segundos. Corre
     * dentro del tenant de la transaccion; RLS acota lineas y ordenes.
     */
    @Query(nativeQuery = true, value = """
            SELECT oi.product_id,
                   count(*) AS samples,
                   percentile_cont(0.75) WITHIN GROUP (ORDER BY extract(epoch FROM
                       oi.ready_at - greatest(oi.ordered_at, coalesce(o.sent_to_kitchen_at, oi.ordered_at))))
                       AS p75_seconds
              FROM order_items oi
              JOIN orders o ON o.id = oi.order_id
             WHERE oi.ready_at IS NOT NULL
               AND oi.ready_at >= :since
               AND oi.product_id IN (:productIds)
             GROUP BY oi.product_id
            """)
    List<Object[]> preparationHistory(@Param("since") Instant since,
                                      @Param("productIds") Collection<UUID> productIds);

    /**
     * Lo mismo para toda la cocina, separado por si el platillo se pidio en la
     * franja horaria indicada (hora local del restaurante, +-2 h) o no. Dos
     * filas como maximo: in_band, muestras, p75_segundos.
     */
    @Query(nativeQuery = true, value = """
            SELECT (abs(extract(hour FROM (oi.ordered_at AT TIME ZONE :zone)) - :hour) <= 2) AS in_band,
                   count(*) AS samples,
                   percentile_cont(0.75) WITHIN GROUP (ORDER BY extract(epoch FROM
                       oi.ready_at - greatest(oi.ordered_at, coalesce(o.sent_to_kitchen_at, oi.ordered_at))))
                       AS p75_seconds
              FROM order_items oi
              JOIN orders o ON o.id = oi.order_id
             WHERE oi.ready_at IS NOT NULL
               AND oi.ready_at >= :since
             GROUP BY 1
            """)
    List<Object[]> kitchenPreparationByHourBand(@Param("since") Instant since,
                                                @Param("zone") String zone,
                                                @Param("hour") int hour);

    /** Platillos que la cocina tiene por delante: pendientes o en preparacion de ordenes enviadas antes. */
    @Query("""
            select count(oi) from OrderItem oi, Order o
             where o.id = oi.orderId
               and oi.kitchenStatus in (com.callejon9.order.domain.KitchenItemStatus.PENDING,
                                        com.callejon9.order.domain.KitchenItemStatus.IN_PREPARATION)
               and o.status = com.callejon9.order.domain.OrderStatus.SENT
               and o.sentToKitchenAt < :sentBefore
            """)
    long countKitchenQueueAhead(@Param("sentBefore") Instant sentBefore);

    /** Platillos que la cocina dejo listos desde {@code since}: su ritmo real. */
    long countByReadyAtAfter(Instant since);

    /**
     * Pares de productos que aparecen juntos en cuentas cobradas desde
     * {@code since}. Cada fila: producto_a, producto_b, cuentas_juntos,
     * cuentas_con_a, cuentas_con_b, cuentas_totales. RLS acota al restaurante
     * de la transaccion.
     */
    @Query(nativeQuery = true, value = """
            WITH baskets AS (
                SELECT DISTINCT s.order_id, oi.product_id
                  FROM sales s
                  JOIN order_items oi ON oi.order_id = s.order_id
                 WHERE s.status = 'COMPLETED' AND s.created_at >= :since AND oi.product_id IS NOT NULL
            ), counts AS (
                SELECT product_id, count(*) AS n FROM baskets GROUP BY product_id
            ), total AS (
                SELECT count(DISTINCT order_id) AS t FROM baskets
            )
            SELECT a.product_id, b.product_id, count(*) AS together, ca.n, cb.n, (SELECT t FROM total)
              FROM baskets a
              JOIN baskets b ON a.order_id = b.order_id AND a.product_id <> b.product_id
              JOIN counts ca ON ca.product_id = a.product_id
              JOIN counts cb ON cb.product_id = b.product_id
             GROUP BY a.product_id, b.product_id, ca.n, cb.n
            HAVING count(*) >= :minTogether
            """)
    List<Object[]> coOrderedPairs(@Param("since") Instant since, @Param("minTogether") long minTogether);
}
