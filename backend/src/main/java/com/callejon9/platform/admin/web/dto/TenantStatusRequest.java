package com.callejon9.platform.admin.web.dto;

import jakarta.validation.constraints.NotNull;

public record TenantStatusRequest(@NotNull Boolean active) {
}
