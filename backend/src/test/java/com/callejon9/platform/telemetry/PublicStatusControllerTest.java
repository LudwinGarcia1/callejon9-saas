package com.callejon9.platform.telemetry;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Estado publico de la plataforma")
class PublicStatusControllerTest {

    @Autowired private MockMvc mockMvc;

    @Test
    @DisplayName("responde sin sesion con el estado actual; sin token de Sentry no hay historial")
    void anonymousStatus() throws Exception {
        mockMvc.perform(get("/api/v1/public/status"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "max-age=30, public"))
                .andExpect(jsonPath("$.overall").value("OPERATIONAL"))
                .andExpect(jsonPath("$.components[1].name").value("Base de datos"))
                .andExpect(jsonPath("$.components[1].status").value("OPERATIONAL"))
                .andExpect(jsonPath("$.history.available").value(false))
                .andExpect(jsonPath("$.history.sloPercent").value(99.5));
    }
}
