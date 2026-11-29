package com.callejon9.order.web.dto;

/**
 * Por que una mesa necesita al mesero. {@code BILL} pesa mas que
 * {@code WAITER}: si una mesa que pidio la cuenta vuelve a tocar la campana,
 * sigue pendiente como cuenta, para que el mesero llegue con el ticket.
 */
public enum WaiterCallReason {
    /** «Llamar al mesero» desde el menu QR. */
    WAITER,
    /** «Cuenta» desde el menu QR: el mesero lleva el ticket a la mesa. */
    BILL
}
