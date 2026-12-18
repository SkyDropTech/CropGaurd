from app.schemas.report import CloudPrediction, MobilePredictionPayload
from app.services.hybrid_ai import compare_hybrid_predictions


def _cloud(class_id: str, confidence: float, is_uncertain: bool = False) -> CloudPrediction:
    return CloudPrediction(
        class_id=class_id,
        crop="Tomato",
        disease="Early Blight",
        confidence=confidence,
        top1_prob=confidence / 100.0,
        margin=0.4,
        is_uncertain=is_uncertain,
        model_version="mobilenet_v3_small_cloud",
        trained_checkpoint=False,
    )


def test_hybrid_agreement_never_averages_and_marks_synced() -> None:
    mobile = MobilePredictionPayload(
        class_id="Tomato_Early_blight",
        crop="Tomato",
        disease="Early Blight",
        confidence=91.0,
        is_uncertain=False,
    )
    cloud = _cloud("Tomato_Early_blight", 78.0, is_uncertain=False)
    result = compare_hybrid_predictions(mobile, cloud)
    assert result.agreement_status == "agreed"
    assert result.disagreement_flagged is False
    assert result.review_status == "synced"


def test_hybrid_disagreement_flags_case() -> None:
    mobile = MobilePredictionPayload(
        class_id="Tomato_Early_blight",
        crop="Tomato",
        disease="Early Blight",
        confidence=88.0,
        is_uncertain=False,
    )
    cloud = _cloud("Tomato_Late_blight", 82.0, is_uncertain=False)
    result = compare_hybrid_predictions(mobile, cloud)
    assert result.agreement_status == "disagreed"
    assert result.disagreement_flagged is True
    assert result.review_status == "flagged_disagreement"


def test_hybrid_both_uncertain_routes_to_pending_review() -> None:
    mobile = MobilePredictionPayload(
        class_id="unknown",
        crop="Uncertain",
        disease="Unknown",
        confidence=35.0,
        is_uncertain=True,
    )
    cloud = _cloud("unknown", 31.0, is_uncertain=True)
    result = compare_hybrid_predictions(mobile, cloud)
    assert result.agreement_status == "both_uncertain"
    assert result.disagreement_flagged is True
    assert result.review_status == "pending_review"
