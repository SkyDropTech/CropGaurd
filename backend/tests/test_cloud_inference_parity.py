from __future__ import annotations

from pathlib import Path

from app.core.classes import is_valid_class_id
from app.core.config import load_settings
from app.services.cloud_inference import CloudInferenceService


def test_cloud_inference_loads_trained_onnx_and_temperature() -> None:
    settings = load_settings()
    assert settings.onnx_model_path.exists()

    service = CloudInferenceService(
        model_path=settings.onnx_model_path,
        classes_path=settings.classes_path,
    )
    sample_img = next(
        (settings.classes_path.parent / "data_smoke_test" / "Tomato_Early_blight").glob("*.JPG")
    )
    prediction = service.predict(sample_img.read_bytes())

    assert service._trained_checkpoint is True
    assert abs(service._temperature - 1.5423) < 1e-4
    assert is_valid_class_id(prediction.class_id)
    assert prediction.trained_checkpoint is True
    assert prediction.model_version == "mobilenet_v3_large"
    assert prediction.class_id == "Tomato_Early_blight"
