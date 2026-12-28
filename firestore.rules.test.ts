/**
 * Security Rule Verification Scenarios for KINRAI AI V6 (Reservation-first Edition)
 *
 * Verified against Eight Pillars & V6 Invariants:
 * 1. Unauthenticated read/write on reservationOffers, pickupSlots, reservations, demandInterests -> DENY.
 * 2. Student tampering priceSatangSnapshot or totalSatang on reservations create -> DENY.
 * 3. Student creating reservation without atomically incrementing pickupSlots.bookedQty -> DENY.
 * 4. Student booking closed/draft offer or overbooking bookedQty > quota -> DENY.
 * 5. Student A reading/cancelling Student B's reservation or demandInterest -> DENY.
 * 6. Student attempting vendor-only status transition (confirmed -> ready / collected) -> DENY.
 * 7. Double cancellation or cancelling collected/terminal reservation -> DENY.
 * 8. Non-owner vendor editing another stall's offer or slot quota -> DENY.
 * 9. Vendor reducing slot quota below existing bookedQty -> DENY.
 * 10. Student creating duplicate demandInterest with non-deterministic ID -> DENY.
 * 11. Shadow/ghost fields or unverified email admin spoof -> DENY.
 * 12. Legacy collections (users, menuItems, orders, votingOptions, promotions) remain hardened.
 */
export const SECURITY_TEST_CASES = [
  'unauthenticated_denied',
  'reservation_price_tampering_denied',
  'reservation_without_atomic_slot_increment_denied',
  'overbooking_and_closed_slot_denied',
  'cross_user_reservation_and_waitlist_isolated',
  'student_vendor_status_escalation_denied',
  'double_cancellation_and_terminal_mutation_denied',
  'cross_stall_vendor_mutation_denied',
  'quota_reduction_below_booked_denied',
  'duplicate_waitlist_interest_denied',
  'shadow_fields_and_unverified_email_denied',
  'legacy_collections_preserved',
] as const;
