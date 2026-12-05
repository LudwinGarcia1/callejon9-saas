package com.callejon9.reservation.service;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.reservation.domain.ReservationEntryType;
import com.callejon9.reservation.domain.ReservationStatus;
import com.callejon9.reservation.domain.TenantReservation;
import com.callejon9.reservation.web.dto.CreateReservationRequest;
import com.callejon9.reservation.web.dto.UpdateReservationRequest;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.table.domain.RestaurantTable;
import com.callejon9.table.domain.TableStatus;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.table.service.TableService;
import com.callejon9.tenancy.TenantContext;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReservationServiceTest {

    @Mock private TenantRepository tenantRepository;
    @Mock private RestaurantTableRepository tableRepository;
    @Mock private TableService tableService;
    @Mock private PlatformTransactionManager transactionManager;

    private ReservationService service;

    @BeforeEach
    void setUp() {
        service = new ReservationService(
                tenantRepository, tableRepository, tableService, new TransactionTemplate(transactionManager));
    }

    @Test
    @DisplayName("createPublic registra reservación con código RES- y rechaza cuando reservationsEnabled es false")
    void createPublic_CreatesAndRespectsToggle() {
        UUID tenantId = UUID.randomUUID();
        Tenant tenant = Tenant.builder().slug("brasa").name("Brasa").active(true).reservationsEnabled(true).build();
        tenant.setId(tenantId);

        when(tenantRepository.findBySlug("brasa")).thenReturn(Optional.of(tenant));
        when(tenantRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(tenant));

        TenantReservation created = service.createPublic("brasa", new CreateReservationRequest(
                "RESERVATION", "Sofía Torres", "5512345678", 4, "2026-12-10", "20:00", null, "Terraza"));

        assertThat(created.code()).startsWith("RES-");
        assertThat(created.status()).isEqualTo(ReservationStatus.PENDING);
        assertThat(created.partySize()).isEqualTo(4);
        assertThat(tenant.getReservations()).hasSize(1);

        tenant.setReservationsEnabled(false);
        assertThatThrownBy(() -> service.createPublic("brasa", new CreateReservationRequest(
                "WAITLIST", "Juan", "5599998888", 2, null, null, null, null)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("reservaciones");
    }

    @Test
    @DisplayName("Asignar mesa libre cambia su estado a RESERVED y cancelar la libera a FREE")
    void update_AssignsTableToReservedAndReleasesOnCancel() {
        UUID tenantId = UUID.randomUUID();
        UUID tableId = UUID.randomUUID();
        TenantReservation existing = new TenantReservation(
                "res-1", "RES-4422", ReservationEntryType.RESERVATION,
                "Ana", "5511223344", 3, "2026-12-10", "19:30",
                ReservationStatus.PENDING, null, null, null, Instant.now());

        Tenant tenant = Tenant.builder().slug("brasa").active(true).reservations(List.of(existing)).build();
        tenant.setId(tenantId);

        RestaurantTable table = RestaurantTable.builder().number(7).capacity(4).status(TableStatus.FREE).active(true).build();
        table.setId(tableId);

        when(tenantRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(tenant));
        when(tableRepository.findById(tableId)).thenReturn(Optional.of(table));

        TenantReservation assigned = TenantContext.callAs(tenantId, () ->
                service.updateForCurrentTenant("res-1", new UpdateReservationRequest(null, tableId, false, null)));

        assertThat(assigned.tableId()).isEqualTo(tableId);
        assertThat(assigned.tableNumber()).isEqualTo(7);
        assertThat(assigned.status()).isEqualTo(ReservationStatus.CONFIRMED);
        verify(tableService).changeStatus(tableId, TableStatus.RESERVED);

        table.setStatus(TableStatus.RESERVED);
        TenantReservation canceled = TenantContext.callAs(tenantId, () ->
                service.updateForCurrentTenant("res-1", new UpdateReservationRequest("CANCELED", null, false, null)));

        assertThat(canceled.status()).isEqualTo(ReservationStatus.CANCELED);
        assertThat(canceled.tableId()).isNull();
        verify(tableService).changeStatus(tableId, TableStatus.FREE);
    }
}
