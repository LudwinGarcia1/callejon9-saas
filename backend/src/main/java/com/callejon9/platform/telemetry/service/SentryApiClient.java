package com.callejon9.platform.telemetry.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Cliente minimo de la API de Sentry: un GET autenticado bajo
 * {@code /api/0/organizations/{org}/}. Solo lee; nunca modifica Sentry.
 */
@Component
public class SentryApiClient {

    private static final Logger log = LoggerFactory.getLogger(SentryApiClient.class);

    private final SentryTelemetryProperties properties;
    private final RestClient restClient;

    public SentryApiClient(SentryTelemetryProperties properties, RestClient.Builder builder) {
        this.properties = properties;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(properties.timeout());
        requestFactory.setReadTimeout(properties.timeout());
        this.restClient = builder
                .baseUrl(properties.apiUrl())
                .requestFactory(requestFactory)
                .build();
    }

    /**
     * @param resource ruta relativa a la organizacion, por ejemplo {@code events/}
     */
    public JsonNode get(String resource, MultiValueMap<String, String> params) {
        if (!properties.configured()) {
            throw new TelemetryNotConfiguredException();
        }
        try {
            return restClient.get()
                    .uri(uri -> uri.path("/api/0/organizations/{org}/" + resource)
                            .queryParams(params)
                            .build(properties.organization()))
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + properties.apiToken())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException exception) {
            // Sin la URL ni el mensaje: podrian repetir el token o la consulta completa.
            log.warn("Sentry no respondio a la consulta de {}: {}", resource,
                    exception.getClass().getSimpleName());
            throw new TelemetryUnavailableException(exception);
        }
    }
}
