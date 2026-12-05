package com.callejon9.marketing.web;

import com.callejon9.marketing.service.MarketingService;
import com.callejon9.marketing.web.dto.CouponValidationResponse;
import com.callejon9.marketing.web.dto.LoyaltyDtos;
import com.callejon9.marketing.web.dto.ValidateCouponRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints publicos de cupones y tarjeta de sellos digital para /m/[slug] y /m/[slug]/[table]. */
@RestController
@RequestMapping("/api/v1/public")
public class PublicMarketingController {

    private final MarketingService marketingService;

    public PublicMarketingController(MarketingService marketingService) {
        this.marketingService = marketingService;
    }

    @PostMapping("/{slug}/coupons/validate")
    public CouponValidationResponse validateCoupon(
            @PathVariable String slug,
            @Valid @RequestBody ValidateCouponRequest request) {
        return marketingService.validateCouponPublic(slug, request.code(), request.subtotal());
    }

    @GetMapping("/{slug}/loyalty/card")
    public LoyaltyDtos.CardResponse lookupLoyaltyCard(
            @PathVariable String slug,
            @RequestParam String phone) {
        return marketingService.lookupCardPublic(slug, phone);
    }

    @PostMapping("/{slug}/loyalty/enroll")
    @ResponseStatus(HttpStatus.CREATED)
    public LoyaltyDtos.CardResponse enrollLoyalty(
            @PathVariable String slug,
            @Valid @RequestBody LoyaltyDtos.EnrollRequest request) {
        return marketingService.enrollPublic(slug, request);
    }
}
