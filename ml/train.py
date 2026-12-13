"""Train a small YOLO model. Run: python train.py --epochs 100 --imgsz 960
Tennis balls are tiny: prefer imgsz 960+ if the phone can sustain it, else tile/crop training images."""
import argparse
from ultralytics import YOLO
ap = argparse.ArgumentParser()
ap.add_argument('--model', default='yolov8n.pt'); ap.add_argument('--epochs', type=int, default=100)
ap.add_argument('--imgsz', type=int, default=640); ap.add_argument('--batch', type=int, default=16)
a = ap.parse_args()
YOLO(a.model).train(data='data.yaml', epochs=a.epochs, imgsz=a.imgsz, batch=a.batch,
                    degrees=5, translate=0.1, scale=0.3, fliplr=0.5, hsv_h=0.02, hsv_s=0.5, hsv_v=0.4, mosaic=1.0)
