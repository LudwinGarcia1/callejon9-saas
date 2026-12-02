package com.callejon9.platform.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.service.TenantOnboardingService;
import com.callejon9.support.TestSessions;
import com.callejon9.table.domain.RestaurantTable;
import com.callejon9.table.domain.TableStatus;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.tenancy.TenantContext;
import com.callejon9.user.domain.User;
import com.callejon9.user.domain.UserRole;
import com.callejon9.user.repository.UserRepository;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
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
 * Panel de plataforma: restaurantes, suscripciones, bloqueo administrativo,
 * cambio de plan y catalogo de planes, contra PostgreSQL real con RLS.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Panel de plataforma")
class PlatformAdminControllerTest {

    private static final String PREFIX = "panel-plataforma";
    private static final String PASSWORD = "Secreto123!";

    @Autowired private MockMvc mockMvc;
    @Autowired private TestSessions testSessions;
    @Autowired private TenantOnboardingService onboardingService;
    @Autowired private UserRepository userRepository;
    @Autowired private RestaurantTableRepository tableRepository;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private JdbcTemplate jdbcTemplate;

    private Cookie superAdmin;
    private Tenant restaurant;
    private Tenant otherRestaurant;
    private String restaurantSlug;
    private String otherSlug;

    @BeforeEach
    void seed() {
        superAdmin = new Cookie("access_token", testSessions.accessTokenForNewUser(PREFIX, UserRole.SUPER_ADMIN));
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        restaurantSlug = PREFIX + "-taqueria-" + suffix;
        otherSlug = PREFIX + "-fonda-" + suffix;
        restaurant = onboardingService.onboard("Taqueria Panel", restaurantSlug,
                "admin@" + restaurantSlug + ".test", "Admin Taqueria", PASSWORD, "FREE");
        otherRestaurant = onboardingService.onboard("Fonda Panel", otherSlug,
                "admin@" + otherSlug + ".test", "Admin Fonda", PASSWORD, "PRO");
    }

    @AfterEach
    void cleanUp() {
        TenantContext.clear();
        testSessions.deleteTenants(PREFIX);
    }

    // --- Consulta ------------------------------------------------------------

    @Test
    @DisplayName("lista restaurantes con su plan y suscripcion vigente, sin la plataforma")
    void listsRestaurants() throws Exception {
        mockMvc.perform(get("/api/v1/platform/tenants").cookie(superAdmin)
                        .param("search", restaurantSlug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].slug").value(restaurantSlug))
                .andExpect(jsonPath("$.content[0].planCode").value("FREE"))
                .andExpect(jsonPath("$.content[0].subscriptionStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.content[0].active").value(true));

        mockMvc.perform(get("/api/v1/platform/tenants").cookie(superAdmin)
                        .param("search", PREFIX).param("plan", "PRO").param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].slug").value(hasItem(otherSlug)))
                .andExpect(jsonPath("$.content[*].slug").value(not(hasItem(restaurantSlug))));

        mockMvc.perform(get("/api/v1/platform/tenants").cookie(superAdmin)
                        .param("search", "platform").param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].slug").value(not(hasItem("platform"))));
    }

    @Test
    @DisplayName("el detalle cuenta usuarios y mesas del restaurante, no de otro")
    void detailCountsUsageOfThatRestaurantOnly() throws Exception {
        addUsers(restaurant, 1);
        addTables(restaurant, 2);
        addUsers(otherRestaurant, 3);

        mockMvc.perform(get("/api/v1/platform/tenants/" + restaurant.getId()).cookie(superAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usage.users").value(2))
                .andExpect(jsonPath("$.usage.maxUsers").value(3))
                .andExpect(jsonPath("$.usage.tables").value(2))
                .andExpect(jsonPath("$.history.length()").value(1));
    }

    @Test
    @DisplayName("el resumen de la plataforma cuenta restaurantes y su ingreso mensual")
    void overview() throws Exception {
        mockMvc.perform(get("/api/v1/platform/overview").cookie(superAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restaurants").value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)))
                .andExpect(jsonPath("$.byPlan[*].code").value(hasItem("PRO")))
                .andExpect(jsonPath("$.monthlyRecurringRevenue")
                        .value(org.hamcrest.Matchers.greaterThanOrEqualTo(499.0)));
    }

    // --- Bloqueo administrativo ----------------------------------------------

    @Test
    @DisplayName("desactivar corta las sesiones abiertas e impide entrar; reactivar lo devuelve")
    void deactivateCutsSessionsAndReactivateRestoresAccess() throws Exception {
        User admin = adminOf(restaurant);
        User otherAdmin = adminOf(otherRestaurant);
        Cookie session = new Cookie("access_token", testSessions.accessTokenFor(admin));
        Cookie otherSession = new Cookie("access_token", testSessions.accessTokenFor(otherAdmin));
        mockMvc.perform(get("/api/v1/auth/me").cookie(session)).andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/platform/tenants/" + restaurant.getId() + "/status").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.active").value(false));

        mockMvc.perform(get("/api/v1/auth/me").cookie(session)).andExpect(status().isUnauthorized());
        login(restaurantSlug, admin.getEmail()).andExpect(status().isUnauthorized());
        // RLS acota la revocacion: el otro restaurante sigue dentro.
        mockMvc.perform(get("/api/v1/auth/me").cookie(otherSession)).andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/platform/tenants/" + restaurant.getId() + "/status").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.active").value(true));
        login(restaurantSlug, admin.getEmail()).andExpect(status().isOk());
    }

    @Test
    @DisplayName("la plataforma no se puede desactivar ni cambiar de plan desde el panel")
    void platformTenantIsNotOperable() throws Exception {
        UUID platformId = jdbcTemplate.queryForObject(
                "SELECT id FROM tenants WHERE slug = 'platform'", UUID.class);

        mockMvc.perform(patch("/api/v1/platform/tenants/" + platformId + "/status").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isConflict());
        mockMvc.perform(put("/api/v1/platform/tenants/" + platformId + "/plan").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"planCode\":\"PRO\"}"))
                .andExpect(status().isConflict());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT active FROM tenants WHERE slug = 'platform'", Boolean.class)).isTrue();
    }

    // --- Cambio de plan ------------------------------------------------------

    @Test
    @DisplayName("cambiar de plan cierra la suscripcion vigente, abre otra y conserva el corte")
    void changePlanKeepsHistoryAndPeriodEnd() throws Exception {
        String periodEnd = jdbcTemplate.queryForObject(
                "SELECT current_period_end::text FROM subscriptions WHERE tenant_id = ? AND status = 'ACTIVE'",
                String.class, restaurant.getId());

        mockMvc.perform(put("/api/v1/platform/tenants/" + restaurant.getId() + "/plan").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"planCode\":\"PRO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.planCode").value("PRO"))
                .andExpect(jsonPath("$.usage.maxUsers").value(15))
                .andExpect(jsonPath("$.history.length()").value(2))
                .andExpect(jsonPath("$.history[1].status").value("CANCELED"));

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT status, canceled_at, current_period_end::text AS period_end FROM subscriptions"
                        + " WHERE tenant_id = ? ORDER BY started_at", restaurant.getId());
        assertThat(rows).hasSize(2);
        assertThat(rows.get(0).get("status")).isEqualTo("CANCELED");
        assertThat(rows.get(0).get("canceled_at")).isNotNull();
        assertThat(rows.get(1).get("status")).isEqualTo("ACTIVE");
        assertThat(rows.get(1).get("period_end")).isEqualTo(periodEnd);

        mockMvc.perform(put("/api/v1/platform/tenants/" + restaurant.getId() + "/plan").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"planCode\":\"PRO\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("no baja a un plan donde el uso actual no cabe")
    void rejectsDowngradeThatDoesNotFit() throws Exception {
        addUsers(otherRestaurant, 3); // 1 administrador + 3 = 4 usuarios; FREE permite 3

        mockMvc.perform(put("/api/v1/platform/tenants/" + otherRestaurant.getId() + "/plan").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"planCode\":\"FREE\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value(containsString("4 usuarios")));

        assertThat(jdbcTemplate.queryForObject(
                "SELECT count(*) FROM subscriptions WHERE tenant_id = ?", Integer.class,
                otherRestaurant.getId())).isEqualTo(1);
    }

    @Test
    @DisplayName("un plan inexistente responde 404")
    void unknownPlan() throws Exception {
        mockMvc.perform(put("/api/v1/platform/tenants/" + restaurant.getId() + "/plan").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"planCode\":\"NO_EXISTE\"}"))
                .andExpect(status().isNotFound());
    }

    // --- Catalogo de planes --------------------------------------------------

    @Test
    @DisplayName("crea y edita planes; valida codigo y limites; el codigo no se repite")
    void createAndEditPlans() throws Exception {
        String code = "PRUEBA_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        mockMvc.perform(post("/api/v1/platform/plans").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"name\":\"Prueba\",\"priceMonthly\":199.50,"
                                + "\"maxUsers\":5,\"maxTables\":10}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.restaurants").value(0));

        mockMvc.perform(post("/api/v1/platform/plans").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"name\":\"Otra\",\"priceMonthly\":1,"
                                + "\"maxUsers\":1,\"maxTables\":1}"))
                .andExpect(status().isConflict());

        mockMvc.perform(post("/api/v1/platform/plans").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"minusculas\",\"name\":\"X\",\"priceMonthly\":1,"
                                + "\"maxUsers\":0,\"maxTables\":1}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/v1/platform/plans/" + code).cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Prueba editada\",\"priceMonthly\":249,"
                                + "\"maxUsers\":8,\"maxTables\":12}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Prueba editada"))
                .andExpect(jsonPath("$.maxUsers").value(8));

        mockMvc.perform(get("/api/v1/platform/plans").cookie(superAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].code").value(hasItem(code)));

        mockMvc.perform(put("/api/v1/platform/plans/NO_EXISTE").cookie(superAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"X\",\"priceMonthly\":1,\"maxUsers\":1,\"maxTables\":1}"))
                .andExpect(status().isNotFound());
    }

    // --- Apoyo ---------------------------------------------------------------

    private org.springframework.test.web.servlet.ResultActions login(String slug, String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"slug\":\"" + slug + "\",\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\"}"));
    }

    private User adminOf(Tenant tenant) {
        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status ->
                userRepository.findAll().stream()
                        .filter(user -> user.getRole() == UserRole.ADMIN)
                        .findFirst()
                        .orElseThrow()));
    }

    private void addUsers(Tenant tenant, int count) {
        for (int i = 0; i < count; i++) {
            testSessions.newUserIn(tenant.getId(), UserRole.WAITER);
        }
    }

    private void addTables(Tenant tenant, int count) {
        TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            for (int i = 1; i <= count; i++) {
                tableRepository.save(RestaurantTable.builder()
                        .number(100 + i).capacity(4).status(TableStatus.FREE).active(true).build());
            }
            return null;
        }));
    }
}
