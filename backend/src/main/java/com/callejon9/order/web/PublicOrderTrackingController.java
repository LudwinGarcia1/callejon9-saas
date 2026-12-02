package com.callejon9.order.web;

import com.callejon9.order.service.OrderTrackingService;
import com.callejon9.order.web.dto.PublicOrderTrackingResponse;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Seguimiento del pedido para el comensal, sin sesion. El token lo entrega
 * el alta del pedido por QR y solo da acceso a ese pedido.
 */
@RestController
@RequestMapping("/api/v1/public")
public class PublicOrderTrackingController {

    private final OrderTrackingService trackingService;

    public PublicOrderTrackingController(OrderTrackingService trackingService) {
        this.trackingService = trackingService;
    }

    @GetMapping("/{slug}/orders/{token}")
    public PublicOrderTrackingResponse track(@PathVariable String slug, @PathVariable UUID token) {
        return trackingService.track(slug, token);
    }
}
