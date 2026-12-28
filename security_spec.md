# KINRAI AI V6 Security Specification

## 1. Data Invariants
1. `ReservationOffer` (`reservationOffers/{offerId}`) belongs to a single `stallId`; only verified owning vendors (`stalls/{stallId}.ownerUid == request.auth.uid`) or verified admins may publish/edit it.
2. `PickupSlot` (`pickupSlots/{slotId}`) requires `quota >= 0`, `bookedQty >= 0`, `bookedQty <= quota`, and `startAt < endAt`. Reducing `quota` below `bookedQty` is strictly denied.
3. `Reservation` (`reservations/{reservationId}`) must be created atomically alongside incrementing the referenced `PickupSlot.bookedQty` (`getAfter`), using authoritative `offer.priceSatang` (`totalSatang == priceSatangSnapshot * quantity`) and `paymentMode == 'pay_at_pickup'`.
4. Valid cancellations from `confirmed` -> `cancelled` decrement `PickupSlot.bookedQty` once atomically (`getAfter`). Terminal statuses (`collected`, `cancelled`, `no_show`) cannot be reverted by students or cancelled for quota refunds.
5. `DemandInterest` (`demandInterests/{interestId}`) uses deterministic ID `{uid}_{slotId}`, preventing duplicate waitlist counts per student/slot and hiding student identities from peers.
6. Legacy collections (`users`, `menuItems`, `orders`, `votingOptions`, `promotions`) retain full hardened rules without regression.

## 2. Dirty Dozen Payloads (Verified PERMISSION_DENIED)
1. Unauthenticated write to `reservationOffers`, `pickupSlots`, `reservations`, or `demandInterests`.
2. Student tampering `priceSatangSnapshot: 100` or `totalSatang: 100` on `reservations` create when `offer.priceSatang == 4500`.
3. Student attempting to create a reservation directly without atomically incrementing `pickupSlots/{slotId}.bookedQty`.
4. Student attempting to overbook (`bookedQty > quota`) or book into a `closed` slot or `draft` offer.
5. Student A reading or cancelling Student B's `reservations/{resId}` or reading Student B's `demandInterests/{id}`.
6. Student attempting to transition own reservation to `ready` or `collected` (vendor-only transitions).
7. Student cancelling the same reservation twice or cancelling after `collected` to inflate available quota.
8. Non-owner vendor attempting to create/edit `reservationOffers` or `pickupSlots` for another `stallId`.
9. Vendor attempting to reduce `pickupSlots/{slotId}.quota` below existing `bookedQty`.
10. Student creating a duplicate waitlist entry with custom `interestId` not matching `{uid}_{slotId}` or another `userId`.
11. Shadow/ghost field injection (`isPaid: true`, `adminOverride: true`) on any write.
12. Unverified-email token spoofing admin email (`email_verified: false`).
