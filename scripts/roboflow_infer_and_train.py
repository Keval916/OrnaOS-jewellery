"""
OrnaOS — Roboflow Serverless Inference & Dataset Training Helper

Uses ROBOFLOW_API_KEY and ROBOFLOW_WORKSPACE_ID from environment (.env.local).
Never hardcode API keys in committed source files.

Usage examples:
  1) Run live RF-DETR inference on a jewellery photo:
     python scripts/roboflow_infer_and_train.py infer --image path/to/ring.jpg --model rfdetr-base

  2) Upload a labelled dataset folder to Kevals Workspace for custom training:
     python scripts/roboflow_infer_and_train.py upload --project ornaos-jewellery-qc --dataset ./dataset
"""
import argparse
import os
from pathlib import Path


def load_env_local():
    env_path = Path(__file__).resolve().parent.parent / ".env.local"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


def cmd_infer(args):
    from inference_sdk import InferenceHTTPClient

    api_key = os.environ.get("ROBOFLOW_API_KEY")
    api_url = os.environ.get("ROBOFLOW_API_URL", "https://serverless.roboflow.com")
    if not api_key:
        raise SystemExit("ERROR: ROBOFLOW_API_KEY is missing. Configure it in .env.local or environment.")

    client = InferenceHTTPClient(api_url=api_url, api_key=api_key)
    result = client.infer(args.image, model_id=args.model)
    print(result)


def cmd_upload(args):
    try:
        from roboflow import Roboflow
    except ImportError:
        raise SystemExit("Install the training SDK first: pip install roboflow")

    api_key = os.environ.get("ROBOFLOW_API_KEY")
    workspace_id = args.workspace or os.environ.get("ROBOFLOW_WORKSPACE_ID")
    if not api_key or not workspace_id:
        raise SystemExit("ERROR: ROBOFLOW_API_KEY and ROBOFLOW_WORKSPACE_ID are required.")

    if not os.path.isdir(args.dataset):
        raise SystemExit(f"ERROR: Dataset directory not found: {args.dataset}")

    rf = Roboflow(api_key=api_key)
    ws = rf.workspace(workspace_id)
    ws.upload_dataset(
        dataset_path=args.dataset,
        project_name=args.project,
        num_workers=4,
        project_license="private",
        project_type=args.project_type,
    )
    print(f"Uploaded dataset to https://app.roboflow.com/{workspace_id}/{args.project}")
    print("Next: Generate a dataset version and start RF-DETR training in Roboflow.")


def main():
    load_env_local()
    parser = argparse.ArgumentParser(description="OrnaOS Roboflow helper")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_infer = sub.add_parser("infer", help="Run serverless inference on an image")
    p_infer.add_argument("--image", required=True)
    p_infer.add_argument("--model", default="rfdetr-base")
    p_infer.set_defaults(func=cmd_infer)

    p_upload = sub.add_parser("upload", help="Upload a labelled dataset folder to Roboflow")
    p_upload.add_argument("--workspace", default=None)
    p_upload.add_argument("--project", default="ornaos-jewellery")
    p_upload.add_argument("--dataset", required=True)
    p_upload.add_argument("--project-type", default="classification")
    p_upload.set_defaults(func=cmd_upload)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
