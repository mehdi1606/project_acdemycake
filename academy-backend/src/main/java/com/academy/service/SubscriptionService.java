package com.academy.service;

import com.academy.dto.response.PageResponse;
import com.academy.dto.response.PaymentResponse;
import com.academy.dto.response.SubscriptionPlanResponse;
import com.academy.dto.response.SubscriptionResponse;

import java.util.List;
import java.util.UUID;

public interface SubscriptionService {

    List<SubscriptionPlanResponse> getSubscriptionPlans();

    PaymentResponse subscribe(String planId, String couponCode);

    SubscriptionResponse getMySubscription();

    void cancelSubscription();

    SubscriptionResponse reactivateSubscription();

    PageResponse<SubscriptionResponse> getAllSubscriptions(int page, int size, String status);

    PageResponse<SubscriptionResponse> getSubscriptionHistory(int page, int size);

    void processSuccessfulPayment(String transactionId, String payzoneTransactionId);

    void processFailedPayment(String transactionId, String reason);

    void checkAndExpireSubscriptions();

    void sendExpiryReminders();

    SubscriptionResponse adminActivateSubscription(UUID userId);

    /** Ends the user's subscription now (after a full refund). */
    void revokeForRefund(com.academy.entity.User user);
    /** A prize: adds a free premium period (no payment), e.g. for a challenge winner. */
    com.academy.entity.Subscription grantPrize(com.academy.entity.User user, int years, String reference);
}
