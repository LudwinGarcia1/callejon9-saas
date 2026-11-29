package com.callejon9.order.repository;

import com.callejon9.order.domain.OrderItem;
import java.time.Instant;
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
}
