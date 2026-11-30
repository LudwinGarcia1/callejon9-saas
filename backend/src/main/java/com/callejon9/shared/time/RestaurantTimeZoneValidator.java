package com.callejon9.shared.time;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class RestaurantTimeZoneValidator implements ConstraintValidator<RestaurantTimeZone, String> {

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null) {
            return true;
        }
        return !value.isBlank() && RestaurantTimeZones.isSupported(value);
    }
}
