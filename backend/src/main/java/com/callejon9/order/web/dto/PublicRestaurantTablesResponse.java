package com.callejon9.order.web.dto;

import java.util.List;

/**
 * Portada del QR del restaurante: su nombre y los numeros de sus mesas
 * activas, de menor a mayor. Solo el numero: estado, capacidad y mesero son
 * datos internos del piso.
 */
public record PublicRestaurantTablesResponse(String restaurantName, String slug, List<Integer> tableNumbers) {
}
