# OrnaOS Model Training and Evaluation

## Current State

No model training pipeline, Roboflow project configuration, labeled dataset, evaluation report or model-weight release process was found. The product calls pretrained local Ollama/Whisper components and Tesseract OCR; these integrations must not be described as custom-trained models. The CAD generator is deterministic geometry code, not a trained model.

## Proposed Vision Workflow

1. Define separate tasks: product category classification, visible component detection, visible defect triage and tray piece counting.
2. Collect images only with documented customer consent and approved retention; keep confidential customer images local unless explicit sharing approval exists.
3. Write annotation instructions, label taxonomy and ambiguity rules; review labels with jewellery/domain experts.
4. Split train/validation/test by product identity, design, production batch and capture session to avoid leakage.
5. Version and checksum data, annotations, training configuration, source code and model weights.
6. Select a model with a commercially compatible license; verify model code, pretrained weights, dataset and hosting terms independently.
7. Train in a controlled environment; record dataset provenance, hardware, software versions and reproducibility details.
8. Evaluate precision, recall, mAP, false-negative rates and per-class confusion on a held-out set and real workshop imagery.
9. Test robustness to lighting, reflections, occlusion, camera angle and background changes.
10. Export a supported local format such as ONNX only after verifying the model/license/runtime combination.
11. Deploy inference behind an optional entitlement and local API; never expose Roboflow credentials to the browser.
12. Collect opt-in corrections, review them, and retrain only through a human-approved dataset release. Keep model version rollback and monitoring.

## Safety Boundaries

Computer vision may suggest visible category/components/defects. It cannot certify metal purity, weight, HUID/hallmark, gemstone authenticity or financial value. Inspection results are advisory until a qualified person verifies them. Do not claim a model has been trained or is production-accurate until test results support that claim.
