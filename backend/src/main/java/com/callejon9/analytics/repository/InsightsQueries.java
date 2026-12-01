package com.callejon9.analytics.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Consultas del pronostico y las alertas de analitica. Corren dentro de la
 * transaccion del servicio, que se abre con el tenant de la sesion publicado:
 * RLS acota ventas, lineas, productos y tiempos de cocina a ese restaurante.
 */
@Repository
public class InsightsQueries {

    public record DayCount(LocalDate day, long sales) {
    }

    public record HourCount(int hour, long sales) {
    }

    public record DayHourCount(LocalDate day, int hour, long sales) {
    }

    public record ProductDayUnits(UUID productId, String name, boolean active, LocalDate day, long units) {
    }

    /** {@code days}: dias distintos con venta en la ventana, para no confundir un pico con una tendencia. */
    public record ProductUnits(UUID productId, String name, boolean active, long units, long days) {
    }

    public record ProductPreparation(UUID productId, String name, long samples, double p75Seconds) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public InsightsQueries(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Ventas completadas por dia local del restaurante; solo dias con ventas. */
    public List<DayCount> salesPerDay(Instant from, Instant to, String zone) {
        return jdbc.query("""
                SELECT (s.created_at AT TIME ZONE :zone)::date AS day, count(*) AS sales
                  FROM sales s
                 WHERE s.status = 'COMPLETED' AND s.created_at >= :from AND s.created_at < :to
                 GROUP BY 1 ORDER BY 1
                """, params(from, to).addValue("zone", zone),
                (rs, i) -> new DayCount(rs.getObject("day", LocalDate.class), rs.getLong("sales")));
    }

    /** Ventas completadas por dia y hora local, para descartar dias atipicos antes de promediar. */
    public List<DayHourCount> salesPerDayHour(Instant from, Instant to, String zone) {
        return jdbc.query("""
                SELECT (s.created_at AT TIME ZONE :zone)::date AS day,
                       extract(hour FROM s.created_at AT TIME ZONE :zone)::int AS hour, count(*) AS sales
                  FROM sales s
                 WHERE s.status = 'COMPLETED' AND s.created_at >= :from AND s.created_at < :to
                 GROUP BY 1, 2
                """, params(from, to).addValue("zone", zone),
                (rs, i) -> new DayHourCount(rs.getObject("day", LocalDate.class), rs.getInt("hour"),
                        rs.getLong("sales")));
    }

    /** Unidades cobradas por producto y dia local, con su estado actual en el catalogo. */
    public List<ProductDayUnits> unitsPerProductPerDay(Instant from, Instant to, String zone) {
        return jdbc.query("""
                SELECT p.id, p.name, p.active, (s.created_at AT TIME ZONE :zone)::date AS day,
                       sum(oi.quantity) AS units
                  FROM sales s
                  JOIN order_items oi ON oi.order_id = s.order_id
                  JOIN products p ON p.id = oi.product_id
                 WHERE s.status = 'COMPLETED' AND s.created_at >= :from AND s.created_at < :to
                 GROUP BY p.id, p.name, p.active, 4
                """, params(from, to).addValue("zone", zone),
                (rs, i) -> new ProductDayUnits(rs.getObject("id", UUID.class), rs.getString("name"),
                        rs.getBoolean("active"), rs.getObject("day", LocalDate.class), rs.getLong("units")));
    }

    /** Percentil 75 del tiempo en cocina por producto, para platillos que quedaron listos en la ventana. */
    public List<ProductPreparation> preparationPerProduct(Instant from, Instant to) {
        return jdbc.query("""
                SELECT oi.product_id, max(oi.product_name) AS name, count(*) AS samples,
                       percentile_cont(0.75) WITHIN GROUP (ORDER BY extract(epoch FROM
                           oi.ready_at - greatest(oi.ordered_at, coalesce(o.sent_to_kitchen_at, oi.ordered_at))))
                           AS p75_seconds
                  FROM order_items oi
                  JOIN orders o ON o.id = oi.order_id
                 WHERE oi.ready_at IS NOT NULL AND oi.ready_at >= :from AND oi.ready_at < :to
                   AND oi.product_id IS NOT NULL
                 GROUP BY oi.product_id
                """, params(from, to),
                (rs, i) -> new ProductPreparation(rs.getObject("product_id", UUID.class), rs.getString("name"),
                        rs.getLong("samples"), rs.getDouble("p75_seconds")));
    }

    private static MapSqlParameterSource params(Instant from, Instant to) {
        return new MapSqlParameterSource()
                // OffsetDateTime en UTC se envia como timestamptz: sin desfase por la zona de la JVM.
                .addValue("from", OffsetDateTime.ofInstant(from, ZoneOffset.UTC))
                .addValue("to", OffsetDateTime.ofInstant(to, ZoneOffset.UTC));
    }
}
