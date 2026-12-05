package com.callejon9.catalog.service;

import com.callejon9.catalog.domain.Category;
import com.callejon9.catalog.domain.PrepStation;
import com.callejon9.catalog.repository.CategoryRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoryService {

    private static final Pattern HH_MM = Pattern.compile("^([01]\\d|2[0-3]):[0-5]\\d$");

    private final CategoryRepository categoryRepository;

    public CategoryService(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    @Transactional(readOnly = true)
    public List<Category> listCategories() {
        return categoryRepository.findAllByOrderBySortOrderAscNameAsc();
    }

    @Transactional
    public Category createCategory(String name, int sortOrder) {
        return createCategory(name, sortOrder, null, null);
    }

    @Transactional
    public Category createCategory(String name, int sortOrder, String availableFrom, String availableUntil) {
        return createCategory(name, sortOrder, availableFrom, availableUntil, null);
    }

    @Transactional
    public Category createCategory(
            String name,
            int sortOrder,
            String availableFrom,
            String availableUntil,
            String nameEn) {
        return createCategory(name, sortOrder, availableFrom, availableUntil, nameEn, null);
    }

    @Transactional
    public Category createCategory(
            String name,
            int sortOrder,
            String availableFrom,
            String availableUntil,
            String nameEn,
            String prepStation) {
        if (categoryRepository.existsByName(name)) {
            throw new BusinessRuleException(
                    "Ya existe una categoria llamada '" + name + "'.");
        }
        String[] schedule = normalizeSchedule(availableFrom, availableUntil);

        return categoryRepository.save(Category.builder()
                .name(name)
                .sortOrder(sortOrder)
                .availableFrom(schedule[0])
                .availableUntil(schedule[1])
                .nameEn(nameEn == null || nameEn.isBlank() ? null : nameEn.trim())
                .prepStation(PrepStation.parseOrDefault(prepStation))
                .build());
    }

    /** Corrige el nombre o el orden de una categoria ya creada. */
    @Transactional
    public Category updateCategory(UUID categoryId, String name, int sortOrder) {
        return updateCategory(categoryId, name, sortOrder, null, null, null, null);
    }

    /** Corrige el nombre, el orden y la franja horaria de una categoria ya creada. */
    @Transactional
    public Category updateCategory(
            UUID categoryId,
            String name,
            int sortOrder,
            String availableFrom,
            String availableUntil) {
        return updateCategory(categoryId, name, sortOrder, availableFrom, availableUntil, null, null);
    }

    /** Corrige el nombre, orden, franja horaria y traduccion al ingles de una categoria. */
    @Transactional
    public Category updateCategory(
            UUID categoryId,
            String name,
            int sortOrder,
            String availableFrom,
            String availableUntil,
            String nameEn) {
        return updateCategory(categoryId, name, sortOrder, availableFrom, availableUntil, nameEn, null);
    }

    /** Corrige el nombre, orden, franja horaria, traduccion y estacion KDS de una categoria. */
    @Transactional
    public Category updateCategory(
            UUID categoryId,
            String name,
            int sortOrder,
            String availableFrom,
            String availableUntil,
            String nameEn,
            String prepStation) {
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("La categoria no existe."));

        if (categoryRepository.existsByNameAndIdNot(name, categoryId)) {
            throw new BusinessRuleException(
                    "Ya existe una categoria llamada '" + name + "'.");
        }
        String[] schedule = normalizeSchedule(availableFrom, availableUntil);

        category.setName(name);
        category.setSortOrder(sortOrder);
        category.setAvailableFrom(schedule[0]);
        category.setAvailableUntil(schedule[1]);
        if (nameEn != null) {
            category.setNameEn(nameEn.isBlank() ? null : nameEn.trim());
        }
        if (prepStation != null && !prepStation.isBlank()) {
            category.setPrepStation(PrepStation.parseOrDefault(prepStation));
        }
        return categoryRepository.save(category);
    }

    private String[] normalizeSchedule(String rawFrom, String rawUntil) {
        String from = rawFrom == null || rawFrom.isBlank() ? null : rawFrom.trim();
        String until = rawUntil == null || rawUntil.isBlank() ? null : rawUntil.trim();
        if (from == null && until == null) {
            return new String[]{null, null};
        }
        if (from == null || until == null) {
            throw new BusinessRuleException(
                    "Para programar una categoría debes indicar tanto la hora de inicio como la de fin.");
        }
        if (!HH_MM.matcher(from).matches() || !HH_MM.matcher(until).matches()) {
            throw new BusinessRuleException("El horario de categoría debe usar el formato HH:mm (ej. 08:00).");
        }
        if (from.equals(until)) {
            throw new BusinessRuleException("La hora de inicio y fin de la categoría no pueden ser iguales.");
        }
        return new String[]{from, until};
    }
}
