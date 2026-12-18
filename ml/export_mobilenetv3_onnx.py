"""Export MobileNetV3-Small (21 PlantVillage classes) to quantized ONNX for on-device inference."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch
import torch.nn as nn
from torchvision.models import (
    MobileNet_V3_Large_Weights,
    MobileNet_V3_Small_Weights,
    mobilenet_v3_large,
    mobilenet_v3_small,
)


def build_model(
    num_classes: int = 21,
    weights_path: Path | None = None,
    arch: str = "mobilenet_v3_small",
) -> tuple[nn.Module, bool]:
    """Builds MobileNetV3 (small or large) with a 21-class head.

    Returns (model, is_trained_checkpoint).
    """
    if weights_path is not None:
        model = (
            mobilenet_v3_large(weights=None)
            if arch == "mobilenet_v3_large"
            else mobilenet_v3_small(weights=None)
        )
        model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
        state = torch.load(weights_path, map_location="cpu", weights_only=True)
        if isinstance(state, dict) and "state_dict" in state:
            state = state["state_dict"]
        model.load_state_dict(state, strict=True)
        model.eval()
        return model, True

    model = (
        mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.DEFAULT)
        if arch == "mobilenet_v3_large"
        else mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.DEFAULT)
    )
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    model.eval()
    return model, False


def export_onnx(
    output_path: Path,
    weights_path: Path | None = None,
    quantize_int8: bool = True,
    arch: str = "mobilenet_v3_small",
    temperature: float = 1.0,
    num_classes: int = 44,
) -> Path:
    model, is_trained = build_model(num_classes=num_classes, weights_path=weights_path, arch=arch)
    dummy_input = torch.randn(1, 3, 224, 224)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    fp32_path = output_path.with_suffix(".fp32.onnx") if quantize_int8 else output_path

    torch.onnx.export(
        model,
        dummy_input,
        str(fp32_path),
        export_params=True,
        opset_version=18,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}},
    )

    # Ensure all weights are embedded in a single self-contained .onnx file for browser ORT Web.
    import onnx

    proto = onnx.load(str(fp32_path), load_external_data=True)
    onnx.save_model(proto, str(fp32_path), save_as_external_data=False)
    Path(f"{fp32_path}.data").unlink(missing_ok=True)

    final_path = fp32_path
    if quantize_int8:
        try:
            from onnxruntime.quantization import QuantType, quantize_dynamic

            quantize_dynamic(
                model_input=str(fp32_path),
                model_output=str(output_path),
                weight_type=QuantType.QUInt8,
            )
            fp32_path.unlink(missing_ok=True)
            Path(f"{fp32_path}.data").unlink(missing_ok=True)
            final_path = output_path
        except ImportError:
            print("Warning: onnxruntime.quantization not installed; keeping FP32 ONNX model.")
            if fp32_path != output_path:
                fp32_path.replace(output_path)
            final_path = output_path

    meta_path = output_path.with_suffix(".meta.json")
    meta = {
        "architecture": arch,
        "num_classes": num_classes,
        "input_shape": [1, 3, 224, 224],
        "normalization": {
            "mean": [0.485, 0.456, 0.406],
            "std": [0.229, 0.224, 0.225],
        },
        "trained_checkpoint": is_trained,
        "quantized_int8": quantize_int8 and final_path == output_path,
        "temperature": temperature,
        "note": (
            "Trained PlantVillage checkpoint"
            if is_trained
            else "ImageNet backbone with untrained 21-class head (for pipeline smoke-testing only; do not report accuracy metrics)."
        ),
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Exported ONNX model to {final_path} (trained={is_trained})")
    return final_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Export MobileNetV3-Small to ONNX.")
    parser.add_argument(
        "--weights",
        type=Path,
        default=None,
        help="Optional path to trained 21-class PyTorch checkpoint (.pt/.pth).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("../frontend/public/models/mobilenetv3_plantvillage_int8.onnx"),
        help="Output ONNX file path.",
    )
    parser.add_argument(
        "--no-quantize",
        action="store_true",
        help="Skip INT8 dynamic quantization.",
    )
    parser.add_argument(
        "--arch",
        choices=["mobilenet_v3_small", "mobilenet_v3_large"],
        default="mobilenet_v3_small",
    )
    parser.add_argument("--temperature", type=float, default=1.0)
    parser.add_argument("--num-classes", type=int, default=44)
    args = parser.parse_args()
    export_onnx(
        args.output,
        weights_path=args.weights,
        quantize_int8=not args.no_quantize,
        arch=args.arch,
        temperature=args.temperature,
        num_classes=args.num_classes,
    )


if __name__ == "__main__":
    main()
