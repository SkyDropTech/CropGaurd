from __future__ import annotations

from app.schemas.report import CloudPrediction, HybridComparison, MobilePredictionPayload


def compare_hybrid_predictions(
    mobile: MobilePredictionPayload,
    cloud: CloudPrediction,
) -> HybridComparison:
    """Compares independent mobile and cloud predictions without averaging confidences."""
    if mobile.is_uncertain and cloud.is_uncertain:
        return HybridComparison(
            agreement_status="both_uncertain",
            disagreement_flagged=True,
            review_status="pending_review",
            reason="Both mobile and cloud models reported uncertainty; route to assistant/expert.",
        )

    if mobile.is_uncertain:
        return HybridComparison(
            agreement_status="mobile_uncertain",
            disagreement_flagged=True,
            review_status="pending_review",
            reason="Mobile model was uncertain while cloud produced a candidate; flagged for review.",
        )

    if cloud.is_uncertain:
        return HybridComparison(
            agreement_status="cloud_uncertain",
            disagreement_flagged=True,
            review_status="pending_review",
            reason="Cloud model was uncertain; flagged for investigation.",
        )

    if mobile.class_id != cloud.class_id:
        return HybridComparison(
            agreement_status="disagreed",
            disagreement_flagged=True,
            review_status="flagged_disagreement",
            reason=(
                f"Model disagreement: mobile predicted '{mobile.class_id}' "
                f"while cloud predicted '{cloud.class_id}'."
            ),
        )

    return HybridComparison(
        agreement_status="agreed",
        disagreement_flagged=False,
        review_status="synced",
        reason=f"Mobile and cloud models independently agreed on '{cloud.class_id}'.",
    )
