package com.callejon9.ticket.service;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.tenancy.TenantContext;
import com.callejon9.ticket.domain.Ticket;
import com.callejon9.ticket.repository.TicketRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TicketService {

    private final TicketRepository ticketRepository;
    private final TenantRepository tenantRepository;
    private final TicketPdfGenerator pdfGenerator;

    public TicketService(
            TicketRepository ticketRepository,
            TenantRepository tenantRepository,
            TicketPdfGenerator pdfGenerator) {
        this.ticketRepository = ticketRepository;
        this.tenantRepository = tenantRepository;
        this.pdfGenerator = pdfGenerator;
    }

    @Transactional(readOnly = true)
    public Ticket getTicket(UUID id) {
        return ticketRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("El ticket " + id + " no existe."));
    }

    /** Para el historial de ventas: encontrar un ticket cuando solo se conoce su folio. */
    @Transactional(readOnly = true)
    public Ticket getTicketByFolio(String folio) {
        return ticketRepository.findByFolio(folio)
                .orElseThrow(() -> new ResourceNotFoundException("El ticket con folio " + folio + " no existe."));
    }

    @Transactional(readOnly = true)
    public byte[] generatePdf(UUID id) {
        Ticket ticket = getTicket(id);
        Tenant tenant = tenantRepository.findById(TenantContext.require()).orElse(null);
        String restaurantName = tenant != null ? tenant.getName() : "";
        String slogan = tenant != null ? tenant.getSlogan() : null;
        String taxId = tenant != null ? tenant.getTaxId() : null;
        String ticketFooterMessage = tenant != null ? tenant.getTicketFooterMessage() : null;
        String wifiSsid = tenant != null ? tenant.getWifiSsid() : null;
        String wifiPassword = tenant != null ? tenant.getWifiPassword() : null;
        String currencyCode = tenant != null ? tenant.getCurrencyCode() : Tenant.DEFAULT_CURRENCY_CODE;
        String googleReviewsUrl = tenant != null ? tenant.getGoogleReviewsUrl() : null;
        return pdfGenerator.generate(
                ticket,
                restaurantName,
                slogan,
                taxId,
                ticketFooterMessage,
                wifiSsid,
                wifiPassword,
                currencyCode,
                googleReviewsUrl);
    }
}
