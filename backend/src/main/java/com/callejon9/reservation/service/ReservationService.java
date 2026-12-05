package com.callejon9.reservation.service;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.reservation.domain.ReservationEntryType;
import com.callejon9.reservation.domain.ReservationStatus;
import com.callejon9.reservation.domain.TenantReservation;
import com.callejon9.reservation.web.dto.CreateReservationRequest;
import com.callejon9.reservation.web.dto.UpdateReservationRequest;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.table.domain.RestaurantTable;
import com.callejon9.table.domain.TableStatus;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.table.service.TableService;
import com.callejon9.tenancy.TenantContext;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Gestiona reservaciones en linea y lista de espera (Waitlist) aisladas por tenant,
 * integradas con el estado RESERVED del mapa de mesas.
 */
@Service
public class ReservationService {

    private static final int MAX_STORED_RESERVATIONS = 250;

    private final TenantRepository tenantRepository;
    private final RestaurantTableRepository tableRepository;
    private final TableService tableService;
    private final TransactionTemplate transactionTemplate;

    public ReservationService(
            TenantRepository tenantRepository,
            RestaurantTableRepository tableRepository,
            TableService tableService,
            TransactionTemplate transactionTemplate) {
        this.tenantRepository = tenantRepository;
        this.tableRepository = tableRepository;
        this.tableService = tableService;
        this.transactionTemplate = transactionTemplate;
    }

    @Transactional(readOnly = true)
    public List<TenantReservation> listForCurrentTenant() {
        UUID tenantId = TenantContext.require();
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));
        return sortEntries(tenant.getReservations());
    }

    @Transactional
    public TenantReservation createForCurrentTenant(CreateReservationRequest request) {
        UUID tenantId = TenantContext.require();
        return createInternal(tenantId, request, false);
    }

    /** Creacion publica desde /m/[slug]: abre la transaccion dentro de TenantContext.callAs. */
    public TenantReservation createPublic(String slug, CreateReservationRequest request) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));
        if (!tenant.isReservationsEnabled()) {
            throw new BusinessRuleException("Este restaurante no tiene activas las reservaciones en línea.");
        }
        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(
                status -> createInternal(tenant.getId(), request, true)));
    }

    @Transactional
    public TenantReservation updateForCurrentTenant(String reservationId, UpdateReservationRequest request) {
        UUID tenantId = TenantContext.require();
        Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));

        List<TenantReservation> list = new ArrayList<>(
                tenant.getReservations() != null ? tenant.getReservations() : List.of());

        int index = -1;
        for (int i = 0; i < list.size(); i++) {
            if (list.get(i).id().equals(reservationId)) {
                index = i;
                break;
            }
        }
        if (index < 0) {
            throw new ResourceNotFoundException("La reservación no existe.");
        }

        TenantReservation current = list.get(index);
        ReservationStatus nextStatus = request.status() != null && !request.status().isBlank()
                ? ReservationStatus.valueOf(request.status().trim().toUpperCase())
                : current.status();

        UUID nextTableId = current.tableId();
        Integer nextTableNumber = current.tableNumber();

        if (Boolean.TRUE.equals(request.clearTable())) {
            releaseReservedTableIfApplicable(current.tableId());
            nextTableId = null;
            nextTableNumber = null;
        } else if (request.tableId() != null && !request.tableId().equals(current.tableId())) {
            RestaurantTable table = tableRepository.findById(request.tableId())
                    .orElseThrow(() -> new ResourceNotFoundException("La mesa seleccionada no existe."));
            if (!table.isActive()) {
                throw new BusinessRuleException("La mesa " + table.getNumber() + " está inactiva.");
            }
            if (table.getStatus() == TableStatus.FREE) {
                tableService.changeStatus(table.getId(), TableStatus.RESERVED);
            }
            releaseReservedTableIfApplicable(current.tableId());
            nextTableId = table.getId();
            nextTableNumber = table.getNumber();
            if (nextStatus == ReservationStatus.PENDING) {
                nextStatus = ReservationStatus.CONFIRMED;
            }
        }

        if (nextStatus == ReservationStatus.CANCELED && nextTableId != null) {
            releaseReservedTableIfApplicable(nextTableId);
            nextTableId = null;
            nextTableNumber = null;
        }

        String nextNotes = request.notes() != null
                ? (request.notes().isBlank() ? null : request.notes().trim())
                : current.notes();

        TenantReservation updated = new TenantReservation(
                current.id(),
                current.code(),
                current.entryType(),
                current.customerName(),
                current.customerPhone(),
                current.partySize(),
                current.reservedDate(),
                current.reservedTime(),
                nextStatus,
                nextTableId,
                nextTableNumber,
                nextNotes,
                current.createdAt());

        list.set(index, updated);
        tenant.setReservations(list);
        tenantRepository.save(tenant);
        return updated;
    }

    @Transactional
    public void deleteForCurrentTenant(String reservationId) {
        UUID tenantId = TenantContext.require();
        Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));

        List<TenantReservation> list = new ArrayList<>(
                tenant.getReservations() != null ? tenant.getReservations() : List.of());

        TenantReservation removed = null;
        for (int i = 0; i < list.size(); i++) {
            if (list.get(i).id().equals(reservationId)) {
                removed = list.remove(i);
                break;
            }
        }
        if (removed == null) {
            throw new ResourceNotFoundException("La reservación no existe.");
        }
        if (removed.tableId() != null && removed.status() != ReservationStatus.SEATED) {
            releaseReservedTableIfApplicable(removed.tableId());
        }
        tenant.setReservations(list);
        tenantRepository.save(tenant);
    }

    private TenantReservation createInternal(UUID tenantId, CreateReservationRequest request, boolean isPublic) {
        Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));

        ReservationEntryType type = (request.entryType() != null && !request.entryType().isBlank())
                ? ReservationEntryType.valueOf(request.entryType().trim().toUpperCase())
                : ReservationEntryType.RESERVATION;

        String reservedDate = normalizeBlank(request.reservedDate());
        String reservedTime = normalizeBlank(request.reservedTime());
        if (type == ReservationEntryType.RESERVATION && (reservedDate == null || reservedTime == null)) {
            throw new BusinessRuleException("Indica fecha y hora para registrar la reservación.");
        }

        UUID tableId = null;
        Integer tableNumber = null;
        if (!isPublic && request.tableId() != null) {
            RestaurantTable table = tableRepository.findById(request.tableId())
                    .orElseThrow(() -> new ResourceNotFoundException("La mesa seleccionada no existe."));
            if (table.getStatus() == TableStatus.FREE) {
                tableService.changeStatus(table.getId(), TableStatus.RESERVED);
            }
            tableId = table.getId();
            tableNumber = table.getNumber();
        }

        ReservationStatus initialStatus = type == ReservationEntryType.WAITLIST
                ? ReservationStatus.WAITING
                : (isPublic ? ReservationStatus.PENDING : ReservationStatus.CONFIRMED);

        String prefix = type == ReservationEntryType.WAITLIST ? "WLT-" : "RES-";
        String code = prefix + ThreadLocalRandom.current().nextInt(1000, 9999);

        TenantReservation entry = new TenantReservation(
                UUID.randomUUID().toString(),
                code,
                type,
                request.customerName().trim(),
                request.customerPhone().trim(),
                request.partySize(),
                reservedDate,
                reservedTime,
                initialStatus,
                tableId,
                tableNumber,
                normalizeBlank(request.notes()),
                Instant.now());

        List<TenantReservation> updatedList = new ArrayList<>(
                tenant.getReservations() != null ? tenant.getReservations() : List.of());
        updatedList.add(0, entry);
        if (updatedList.size() > MAX_STORED_RESERVATIONS) {
            updatedList = new ArrayList<>(updatedList.subList(0, MAX_STORED_RESERVATIONS));
        }

        tenant.setReservations(updatedList);
        tenantRepository.save(tenant);
        return entry;
    }

    private void releaseReservedTableIfApplicable(UUID tableId) {
        if (tableId == null) return;
        tableRepository.findById(tableId).ifPresent(table -> {
            if (table.getStatus() == TableStatus.RESERVED) {
                tableService.changeStatus(table.getId(), TableStatus.FREE);
            }
        });
    }

    private List<TenantReservation> sortEntries(List<TenantReservation> entries) {
        if (entries == null || entries.isEmpty()) {
            return List.of();
        }
        return entries.stream()
                .sorted(Comparator
                        .comparingInt((TenantReservation r) -> statusRank(r.status()))
                        .thenComparing(r -> r.reservedDate() != null ? r.reservedDate() : "9999-99-99")
                        .thenComparing(r -> r.reservedTime() != null ? r.reservedTime() : "99:99")
                        .thenComparing(TenantReservation::createdAt, Comparator.reverseOrder()))
                .toList();
    }

    private int statusRank(ReservationStatus status) {
        return switch (status) {
            case WAITING, NOTIFIED -> 0;
            case PENDING, CONFIRMED -> 1;
            case SEATED -> 2;
            case CANCELED -> 3;
        };
    }

    private String normalizeBlank(String s) {
        if (s == null) return null;
        String trimmed = s.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
