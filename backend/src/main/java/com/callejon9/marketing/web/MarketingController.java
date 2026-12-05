package com.callejon9.marketing.web;

import com.callejon9.marketing.domain.LoyaltyMember;
import com.callejon9.marketing.domain.TenantCoupon;
import com.callejon9.marketing.service.MarketingService;
import com.callejon9.marketing.web.dto.CouponValidationResponse;
import com.callejon9.marketing.web.dto.CreateCouponRequest;
import com.callejon9.marketing.web.dto.LoyaltyConfigResponse;
import com.callejon9.marketing.web.dto.LoyaltyDtos;
import com.callejon9.marketing.web.dto.UpdateLoyaltyConfigRequest;
import com.callejon9.marketing.web.dto.ValidateCouponRequest;
import com.callejon9.tenancy.TenantContext;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/marketing")
public class MarketingController {

    private final MarketingService marketingService;

    public MarketingController(MarketingService marketingService) {
        this.marketingService = marketingService;
    }

    @GetMapping("/coupons")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public List<TenantCoupon> listCoupons() {
        return marketingService.listCoupons();
    }

    @PostMapping("/coupons")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public TenantCoupon createCoupon(@Valid @RequestBody CreateCouponRequest request) {
        return marketingService.createCoupon(request);
    }

    @PatchMapping("/coupons/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public TenantCoupon toggleCoupon(
            @PathVariable String id,
            @RequestBody LoyaltyDtos.ToggleCouponRequest request) {
        return marketingService.toggleCoupon(id, request.active());
    }

    @DeleteMapping("/coupons/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void deleteCoupon(@PathVariable String id) {
        marketingService.deleteCoupon(id);
    }

    @PostMapping("/coupons/validate")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public CouponValidationResponse validateCoupon(@Valid @RequestBody ValidateCouponRequest request) {
        return marketingService.validateCouponForCurrentTenant(request.code(), request.subtotal());
    }

    @GetMapping("/loyalty/config")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public LoyaltyConfigResponse getLoyaltyConfig() {
        return marketingService.getLoyaltyConfig();
    }

    @PatchMapping("/loyalty/config")
    @PreAuthorize("hasRole('ADMIN')")
    public LoyaltyConfigResponse updateLoyaltyConfig(@Valid @RequestBody UpdateLoyaltyConfigRequest request) {
        return marketingService.updateLoyaltyConfig(request);
    }

    @GetMapping("/loyalty/members")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public List<LoyaltyMember> listLoyaltyMembers() {
        return marketingService.listLoyaltyMembers();
    }

    @GetMapping("/loyalty/members/lookup")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public LoyaltyDtos.CardResponse lookupMember(@RequestParam String phone) {
        return marketingService.lookupCardCurrentTenant(phone);
    }

    @PostMapping("/loyalty/members/stamp")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public LoyaltyMember earnStamp(@Valid @RequestBody LoyaltyDtos.StampRequest request) {
        BigDecimal amount = request.amountSpent() != null ? request.amountSpent() : BigDecimal.ZERO;
        return marketingService.earnStamp(
                TenantContext.require(), request.customerPhone(), request.customerName(), amount);
    }

    @PostMapping("/loyalty/members/redeem")
    @PreAuthorize("hasAnyRole('ADMIN','CASHIER','WAITER')")
    public LoyaltyMember redeemReward(@Valid @RequestBody LoyaltyDtos.RedeemRequest request) {
        return marketingService.redeemReward(TenantContext.require(), request.customerPhone());
    }
}
