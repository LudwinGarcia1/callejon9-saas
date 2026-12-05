package com.callejon9.catalog.domain;

import com.callejon9.shared.domain.TenantScopedEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "categories")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Category extends TenantScopedEntity {

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    /** Hora de inicio de disponibilidad en formato HH:mm (null = disponible todo el dia). */
    @Column(name = "available_from", length = 5)
    private String availableFrom;

    /** Hora de fin de disponibilidad en formato HH:mm (null = disponible todo el dia). */
    @Column(name = "available_until", length = 5)
    private String availableUntil;

    /** Nombre opcional en ingles para menus bilingues (ES / EN). */
    @Column(name = "name_en", length = 120)
    private String nameEn;

    /** Estacion de preparacion en el KDS (KITCHEN, BAR, DESSERTS, GRILL). */
    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "prep_station", nullable = false, length = 24)
    private PrepStation prepStation = PrepStation.KITCHEN;
}
