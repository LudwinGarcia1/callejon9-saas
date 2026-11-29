package com.callejon9.order;

import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.support.TestSessions;
import com.callejon9.table.domain.RestaurantTable;
import com.callejon9.table.domain.TableStatus;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.tenancy.TenantContext;
import com.callejon9.user.domain.User;
import com.callejon9.user.domain.UserRole;
import jakarta.servlet.http.Cookie;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Las llamadas al mesero quedan pendientes en el backend: una pantalla que no
 * estaba conectada cuando la mesa llamo las recupera aqui, solo las de su
 * restaurante, y «Atendida» las quita para todos.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Llamadas al mesero pendientes")
class WaiterCallControllerTest {

    private static final String SLUG_PREFIX = "llamadas-pendientes";

    @Autowired private MockMvc mockMvc;
    @Autowired private TestSessions testSessions;
    @Autowired private RestaurantTableRepository tableRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    @AfterEach
    void cleanUp() {
        testSessions.deleteTenants(SLUG_PREFIX);
    }

    @Test
    @DisplayName("el mesero recupera la llamada que no vio llegar y al atenderla desaparece")
    void waiterRecoversAndAcknowledgesTheCall() throws Exception {
        User waiter = testSessions.newUser(SLUG_PREFIX, UserRole.WAITER);
        User admin = testSessions.newUserIn(waiter.getTenantId(), UserRole.ADMIN);
        UUID tableId = createTable(waiter.getTenantId(), 7);

        mockMvc.perform(post("/api/v1/public/" + slugOf(waiter) + "/tables/7/call-waiter"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(waiter)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].tableId").value(tableId.toString()))
                .andExpect(jsonPath("$[0].tableNumber").value(7))
                .andExpect(jsonPath("$[0].calledAt").exists())
                .andExpect(jsonPath("$[0].reason").value("WAITER"));

        mockMvc.perform(delete("/api/v1/waiter-calls/" + tableId).cookie(sessionOf(admin)))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(waiter)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    @DisplayName("otro restaurante no ve ni puede atender la llamada")
    void otherTenantNeitherSeesNorAcknowledges() throws Exception {
        User waiterA = testSessions.newUser(SLUG_PREFIX, UserRole.WAITER);
        User waiterB = testSessions.newUser(SLUG_PREFIX, UserRole.WAITER);
        UUID tableId = createTable(waiterA.getTenantId(), 4);

        mockMvc.perform(post("/api/v1/public/" + slugOf(waiterA) + "/tables/4/call-waiter"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(waiterB)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(delete("/api/v1/waiter-calls/" + tableId).cookie(sessionOf(waiterB)))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(waiterA)))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    @DisplayName("cocina y caja no consultan las llamadas; sin sesion se rechaza")
    void onlyWaiterAndAdminCanReadCalls() throws Exception {
        User kitchen = testSessions.newUser(SLUG_PREFIX, UserRole.KITCHEN);
        User cashier = testSessions.newUserIn(kitchen.getTenantId(), UserRole.CASHIER);

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(kitchen)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(cashier)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/waiter-calls"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("la mesa con comanda abierta pide la cuenta y el mesero la ve como cuenta")
    void billRequestReachesTheWaiter() throws Exception {
        User waiter = testSessions.newUser(SLUG_PREFIX, UserRole.WAITER);
        UUID tableId = createTable(waiter.getTenantId(), 8);
        openOrder(waiter.getTenantId(), tableId);

        mockMvc.perform(post("/api/v1/public/" + slugOf(waiter) + "/tables/8/request-bill"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(waiter)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].tableNumber").value(8))
                .andExpect(jsonPath("$[0].reason").value("BILL"));
    }

    @Test
    @DisplayName("sin comanda abierta la cuenta se rechaza y no queda aviso")
    void billRequestWithoutOrderIsRejected() throws Exception {
        User waiter = testSessions.newUser(SLUG_PREFIX, UserRole.WAITER);
        createTable(waiter.getTenantId(), 9);

        mockMvc.perform(post("/api/v1/public/" + slugOf(waiter) + "/tables/9/request-bill"))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/v1/waiter-calls").cookie(sessionOf(waiter)))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    private Cookie sessionOf(User user) {
        return new Cookie("access_token", testSessions.accessTokenFor(user));
    }

    private String slugOf(User user) {
        return jdbcTemplate.queryForObject("SELECT slug FROM tenants WHERE id = ?", String.class, user.getTenantId());
    }

    private UUID createTable(UUID tenantId, int number) {
        return TenantContext.callAs(tenantId, () -> transactionTemplate.execute(status ->
                tableRepository.save(RestaurantTable.builder()
                        .number(number)
                        .capacity(4)
                        .status(TableStatus.FREE)
                        .active(true)
                        .build()).getId()));
    }

    private void openOrder(UUID tenantId, UUID tableId) {
        TenantContext.callAs(tenantId, () -> transactionTemplate.execute(status ->
                orderRepository.save(Order.builder()
                        .folio("CUENTA-" + tableId.toString().substring(0, 8))
                        .tableId(tableId)
                        .guestCount(1)
                        .status(OrderStatus.SENT)
                        .total(BigDecimal.ZERO)
                        .openedAt(Instant.now())
                        .build())));
    }
}
