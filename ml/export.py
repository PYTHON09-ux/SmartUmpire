"""Export to ONNX for onnxruntime-web. Then upload the file on the app's Models page."""
import sys
from ultralytics import YOLO
w = sys.argv[1] if len(sys.argv) > 1 else 'runs/detect/train/weights/best.pt'
imgsz = int(sys.argv[2]) if len(sys.argv) > 2 else 640
print(YOLO(w).export(format='onnx', imgsz=imgsz, opset=12, simplify=True, dynamic=False))
