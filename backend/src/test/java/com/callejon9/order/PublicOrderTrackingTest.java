package com.callejon9.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.callejon9.kitchen.service.KitchenService;
import com.callejon9.order.domain.KitchenItemStatus;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.service.TenantOnboardingService;
import com.callejon9.support.TestSessions;
import com.callejon9.tenancy.TenantContext;
import com.callejon9.user.domain.User;
import com.callejon9.user.domain.UserRole;
import com.callejon9.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Seguimiento del pedido para el comensal: el alta por QR entrega un token,
 * con el se consulta el avance y el tiempo estimado sin sesion, y el token de
 * un restaurante no sirve con el slug de otro.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Seguimiento del pedido por QR")
class PublicOrderTrackingTest {

    private static final String SLUG_A = "seguimiento-a";
    private static final String SLUG_B = "seguimiento-b";

    @Autowired private MockMvc mockMvc;
    @Autowired private TenantOnboardingService onboardingService;
    @Autowired private TestSessions testSessions;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private KitchenService kitchenService;
    @Autowired private OrderRepository orderRepository;
    @Autowired private OrderItemRepository orderItemRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private TransactionTemplate transactionTemplate;

    private Tenant tenantA;
    private String productId;

    @BeforeEach
    void seed() throws Exception {
        tenantA = onboardingService.onboard("Seguimiento A", SLUG_A, "admin@seg-a.com", "Admin", "Secreto123!", "FREE");
        onboardingService.onboard("Seguimiento B", SLUG_B, "admin@seg-b.com", "Admin", "Secreto123!", "FREE");
        Cookie admin = new Cookie("access_token", testSessions.accessTokenFor(adminOf(tenantA)));
        productId = readId(mockMvc.perform(post("/api/v1/products").cookie(admin)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Pozole\",\"price\":120.00}")).andReturn().getResponse().getContentAsString());
        mockMvc.perform(post("/api/v1/tables").cookie(admin).contentType(MediaType.APPLICATION_JSON)
                .content("{\"number\":3,\"capacity\":4}"));
    }

    @AfterEach
    void cleanUp() {
        TenantContext.clear();
        jdbcTemplate.update("DELETE FROM tenants WHERE slug IN (?, ?)", SLUG_A, SLUG_B);
    }

    @Test
    @DisplayName("el comensal sigue su pedido de recibido a entregado, y cocina guarda cada momento")
    void followsOrderThroughKitchen() throws Exception {
        String token = placeOrder();

        mockMvc.perform(get("/api/v1/public/" + SLUG_A + "/orders/" + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("RECEIVED"))
                .andExpect(jsonPath("$.tableNumber").value(3))
                .andExpect(jsonPath("$.items[0].name").value("Pozole"))
                .andExpect(jsonPath("$.items[0].quantity").value(2))
                .andExpect(jsonPath("$.estimatedReadyAt").isNotEmpty())
                // Sin historial propio del platillo, la estimacion es aproximada.
                .andExpect(jsonPath("$.approximate").value(true))
                // Lo que ve el comensal no trae precios ni ids internos.
                .andExpect(jsonPath("$.total").doesNotExist())
                .andExpect(jsonPath("$.items[0].unitPrice").doesNotExist());

        UUID itemId = itemOf(token);
        advance(itemId, KitchenItemStatus.IN_PREPARATION);
        stage(token, "PREPARING");
        advance(itemId, KitchenItemStatus.READY);
        mockMvc.perform(get("/api/v1/public/" + SLUG_A + "/orders/" + token))
                .andExpect(jsonPath("$.stage").value("READY"))
                .andExpect(jsonPath("$.estimatedReadyAt").isEmpty());
        advance(itemId, KitchenItemStatus.DELIVERED);
        stage(token, "DELIVERED");

        // order_items esta bajo RLS: se lee con el tenant del restaurante publicado.
        OrderItem stamped = TenantContext.callAs(tenantA.getId(), () -> transactionTemplate.execute(status ->
                orderItemRepository.findById(itemId).orElseThrow()));
        assertThat(stamped.getPreparingAt()).isNotNull();
        assertThat(stamped.getReadyAt()).isAfterOrEqualTo(stamped.getPreparingAt());
        assertThat(stamped.getDeliveredAt()).isAfterOrEqualTo(stamped.getReadyAt());
    }

    @Test
    @DisplayName("el token no sirve con el slug de otro restaurante ni se puede adivinar")
    void tokenIsScopedToItsRestaurant() throws Exception {
        String token = placeOrder();

        mockMvc.perform(get("/api/v1/public/" + SLUG_B + "/orders/" + token))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/public/" + SLUG_A + "/orders/" + UUID.randomUUID()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/public/no-existe/orders/" + token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("con historial suficiente, la estimacion usa el p75 real del platillo")
    void estimateUsesRealHistory() throws Exception {
        // Seis pozoles anteriores que tardaron 10, 12, 14, 16, 18 y 20 minutos: p75 = 17.5 min.
        Instant base = Instant.now().minus(Duration.ofDays(2));
        for (int minutes = 10; minutes <= 20; minutes += 2) {
            pastItem(base.plus(Duration.ofHours(minutes)), Duration.ofMinutes(minutes));
        }

        String token = placeOrder();
        JsonNode tracking = objectMapper.readTree(mockMvc.perform(
                        get("/api/v1/public/" + SLUG_A + "/orders/" + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.approximate").value(false))
                .andExpect(jsonPath("$.basedOnSamples").value(6))
                .andReturn().getResponse().getContentAsString());

        Instant placedAt = Instant.parse(tracking.get("placedAt").asText());
        Instant estimated = Instant.parse(tracking.get("estimatedReadyAt").asText());
        assertThat(Duration.between(placedAt, estimated).toSeconds())
                .isCloseTo(Duration.ofMinutes(17).plusSeconds(30).toSeconds(), within(5L));
    }

    // --- Apoyo -----------------------------------------------------------

    private String placeOrder() throws Exception {
        String body = mockMvc.perform(post("/api/v1/public/" + SLUG_A + "/tables/3/orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"productId\":\"" + productId + "\",\"quantity\":2}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.trackingToken").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("trackingToken").asText();
    }

    private void stage(String token, String expected) throws Exception {
        mockMvc.perform(get("/api/v1/public/" + SLUG_A + "/orders/" + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value(expected));
    }

    private UUID itemOf(String token) {
        return TenantContext.callAs(tenantA.getId(), () -> transactionTemplate.execute(status -> {
            Order order = orderRepository.findByTrackingToken(UUID.fromString(token)).orElseThrow();
            return orderItemRepository.findByOrderIdOrderByOrderedAt(order.getId()).get(0).getId();
        }));
    }

    private void advance(UUID itemId, KitchenItemStatus status) {
        TenantContext.callAs(tenantA.getId(), () -> transactionTemplate.execute(tx ->
                kitchenService.advanceItemStatus(itemId, status)));
    }

    private void pastItem(Instant sentAt, Duration preparation) {
        TenantContext.callAs(tenantA.getId(), () -> transactionTemplate.execute(status -> {
            Order order = orderRepository.save(Order.builder()
                    .folio("HIST-" + UUID.randomUUID().toString().substring(0, 8))
                    .guestCount(1).status(OrderStatus.PAID).total(BigDecimal.TEN)
                    .openedAt(sentAt).sentToKitchenAt(sentAt).closedAt(sentAt.plus(preparation))
                    .build());
            return orderItemRepository.save(OrderItem.builder()
                    .orderId(order.getId()).productId(UUID.fromString(productId)).productName("Pozole")
                    .unitPrice(BigDecimal.TEN).quantity(1).kitchenStatus(KitchenItemStatus.DELIVERED)
                    .orderedAt(sentAt).readyAt(sentAt.plus(preparation))
                    .build());
        }));
    }

    private User adminOf(Tenant tenant) {
        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status ->
                userRepository.findAll().stream().filter(u -> u.getRole() == UserRole.ADMIN)
                        .findFirst().orElseThrow()));
    }

    private String readId(String json) throws Exception {
        return objectMapper.readTree(json).get("id").asText();
    }
}
