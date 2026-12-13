"""Validate on the held-out TEST split (use footage from a DIFFERENT match/ground than training)."""
import sys
from ultralytics import YOLO
m = YOLO(sys.argv[1] if len(sys.argv) > 1 else 'runs/detect/train/weights/best.pt')
r = m.val(data='data.yaml', split='test')
print('per-class mAP50:', dict(zip(m.names.values(), r.box.ap50)))
print('Record recall for tennis_ball separately: missed balls are what break the downstream rules.')
