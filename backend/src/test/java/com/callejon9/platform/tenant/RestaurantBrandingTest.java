package com.callejon9.platform.tenant;

import com.callejon9.catalog.domain.Category;
import com.callejon9.catalog.repository.CategoryRepository;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.service.TenantOnboardingService;
import com.callejon9.support.TestSessions;
import com.callejon9.tenancy.TenantContext;
import com.callejon9.user.domain.User;
import com.callejon9.user.domain.UserRole;
import com.callejon9.user.repository.UserRepository;
import jakarta.servlet.http.Cookie;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Identidad y estetica de marca por restaurante (CAL-180)")
class RestaurantBrandingTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TenantOnboardingService onboardingService;
    @Autowired private TestSessions testSessions;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private TransactionTemplate transactionTemplate;

    private Tenant tenant;
    private User admin;
    private User waiter;

    @BeforeEach
    void setup() {
        tenant = onboardingService.onboard(
                "Marca Demo",
                "marca-demo",
                "admin@marcademo.com",
                "Admin Marca",
                "Secreto123!",
                "FREE");

        TenantContext.set(tenant.getId());
        try {
            admin = transactionTemplate.execute(status -> userRepository.save(User.builder()
                    .email("admin-brand@marcademo.com")
                    .fullName("Admin Marca")
                    .passwordHash("x")
                    .role(UserRole.ADMIN)
                    .active(true)
                    .build()));

            waiter = transactionTemplate.execute(status -> userRepository.save(User.builder()
                    .email("mesero-brand@marcademo.com")
                    .fullName("Mesero Uno")
                    .passwordHash("x")
                    .role(UserRole.WAITER)
                    .active(true)
                    .build()));

            transactionTemplate.execute(status -> categoryRepository.save(Category.builder()
                    .name("Entradas")
                    .sortOrder(1)
                    .build()));
        } finally {
            TenantContext.clear();
        }
    }

    @AfterEach
    void cleanup() {
        TenantContext.clear();
        jdbcTemplate.update("DELETE FROM tenants WHERE slug = 'marca-demo'");
    }

    private Cookie cookieFor(User user) {
        return new Cookie("access_token", testSessions.accessTokenFor(user));
    }

    @Test
    @DisplayName("GET /api/v1/settings devuelve los valores de marca por defecto")
    void defaultSettings() throws Exception {
        mockMvc.perform(get("/api/v1/settings").cookie(cookieFor(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.slug").value("marca-demo"))
                .andExpect(jsonPath("$.brandHue").value(34))
                .andExpect(jsonPath("$.brandChroma").value(0.13))
                .andExpect(jsonPath("$.brandHueDark").value(45))
                .andExpect(jsonPath("$.brandChromaDark").value(0.14))
                .andExpect(jsonPath("$.themeMode").value("light"))
                .andExpect(jsonPath("$.displayFont").value("serif"))
                .andExpect(jsonPath("$.menuLayout").value("grid"))
                .andExpect(jsonPath("$.cornerRadius").value("organic"))
                .andExpect(jsonPath("$.surfaceMood").value("neutral"));
    }

    @Test
    @DisplayName("PATCH /api/v1/settings actualiza las decisiones de estetica de marca")
    void updateBrandingSettings() throws Exception {
        String payload = """
                {
                  "brandHue": 152,
                  "brandChroma": 0.16,
                  "brandHueDark": 152,
                  "brandChromaDark": 0.18,
                  "themeMode": "dark",
                  "displayFont": "grotesk",
                  "menuLayout": "editorial",
                  "cornerRadius": "classic",
                  "surfaceMood": "warm_paper",
                  "slogan": "Café fresco de altura",
                  "logoUrl": "https://example.com/logo.svg",
                  "bannerUrl": "https://example.com/banner.webp",
                  "ticketFooterMessage": "¡Gracias por visitarnos! Síguenos en @cafedemo",
                  "wifiSsid": "CafeDemo_WiFi",
                  "wifiPassword": "cafedemopassword",
                  "taxId": "DEMO010101XYZ",
                  "promoBannerText": "🎉 2x1 en repostería después de las 18:00 h",
                  "instagramHandle": "@cafedemo",
                  "whatsappNumber": "+529981234567"
                }
                """;

        mockMvc.perform(patch("/api/v1/settings")
                        .cookie(cookieFor(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.brandHue").value(152))
                .andExpect(jsonPath("$.brandChroma").value(0.16))
                .andExpect(jsonPath("$.brandHueDark").value(152))
                .andExpect(jsonPath("$.brandChromaDark").value(0.18))
                .andExpect(jsonPath("$.themeMode").value("dark"))
                .andExpect(jsonPath("$.displayFont").value("grotesk"))
                .andExpect(jsonPath("$.menuLayout").value("editorial"))
                .andExpect(jsonPath("$.cornerRadius").value("classic"))
                .andExpect(jsonPath("$.surfaceMood").value("warm_paper"))
                .andExpect(jsonPath("$.slogan").value("Café fresco de altura"))
                .andExpect(jsonPath("$.logoUrl").value("https://example.com/logo.svg"))
                .andExpect(jsonPath("$.bannerUrl").value("https://example.com/banner.webp"))
                .andExpect(jsonPath("$.ticketFooterMessage").value("¡Gracias por visitarnos! Síguenos en @cafedemo"))
                .andExpect(jsonPath("$.wifiSsid").value("CafeDemo_WiFi"))
                .andExpect(jsonPath("$.wifiPassword").value("cafedemopassword"))
                .andExpect(jsonPath("$.taxId").value("DEMO010101XYZ"))
                .andExpect(jsonPath("$.promoBannerText").value("🎉 2x1 en repostería después de las 18:00 h"))
                .andExpect(jsonPath("$.instagramHandle").value("@cafedemo"))
                .andExpect(jsonPath("$.whatsappNumber").value("+529981234567"));

        // Comprobar persistencia real en PostgreSQL
        Integer savedHue = jdbcTemplate.queryForObject(
                "SELECT brand_hue FROM tenants WHERE id = ?", Integer.class, tenant.getId());
        assertThat(savedHue).isEqualTo(152);

        // Comprobar que GET /api/v1/public/{slug}/catalog entrega la marca al comensal
        mockMvc.perform(get("/api/v1/public/marca-demo/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restaurantName").value("Marca Demo"))
                .andExpect(jsonPath("$.brandHue").value(152))
                .andExpect(jsonPath("$.displayFont").value("grotesk"))
                .andExpect(jsonPath("$.menuLayout").value("editorial"))
                .andExpect(jsonPath("$.cornerRadius").value("classic"))
                .andExpect(jsonPath("$.surfaceMood").value("warm_paper"))
                .andExpect(jsonPath("$.themeMode").value("dark"))
                .andExpect(jsonPath("$.slogan").value("Café fresco de altura"))
                .andExpect(jsonPath("$.logoUrl").value("https://example.com/logo.svg"));

        // Comprobar que GET /api/v1/auth/me entrega la marca a los empleados
        mockMvc.perform(get("/api/v1/auth/me").cookie(cookieFor(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.brandHue").value(152))
                .andExpect(jsonPath("$.displayFont").value("grotesk"))
                .andExpect(jsonPath("$.themeMode").value("dark"));
    }

    @Test
    @DisplayName("Valida limites de tono y opciones invalidas")
    void rejectsInvalidBrandingValues() throws Exception {
        // Tono > 360
        mockMvc.perform(patch("/api/v1/settings")
                        .cookie(cookieFor(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"brandHue\": 400}"))
                .andExpect(status().isBadRequest());

        // Tipografia desconocida
        mockMvc.perform(patch("/api/v1/settings")
                        .cookie(cookieFor(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"displayFont\": \"comic-sans\"}"))
                .andExpect(status().isBadRequest());

        // Modo invalido
        mockMvc.perform(patch("/api/v1/settings")
                        .cookie(cookieFor(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"themeMode\": \"neon\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Solo ADMIN puede modificar la estetica; WAITER recibe 403")
    void nonAdminCannotChangeBranding() throws Exception {
        mockMvc.perform(patch("/api/v1/settings")
                        .cookie(cookieFor(waiter))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"brandHue\": 200}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Acepta las nuevas tipografias gastronomicas playfair, outfit y cinzel")
    void acceptsExpandedGastronomicFonts() throws Exception {
        for (String font : new String[]{"playfair", "outfit", "cinzel"}) {
            mockMvc.perform(patch("/api/v1/settings")
                            .cookie(cookieFor(admin))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"displayFont\": \"" + font + "\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.displayFont").value(font));
        }
    }
}
