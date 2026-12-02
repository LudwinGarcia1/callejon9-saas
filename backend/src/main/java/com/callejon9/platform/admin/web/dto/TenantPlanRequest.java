package com.callejon9.platform.admin.web.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TenantPlanRequest(@NotBlank @Size(max = 40) String planCode) {
}
