# Training the detector

## Dataset layout
```
ml/dataset/images/{train,val,test}/*.jpg
ml/dataset/labels/{train,val,test}/*.txt   # YOLO format: class cx cy w h (all 0..1)
```
Classes (order matters, matches `src/vision/classes.js`): 0 tennis_ball, 1 cricket_bat, 2 batsman, 3 stump, 4 bail, 5 wicketkeeper.

## Collecting and annotating
1. Film real deliveries from the SAME phone position you will use as umpire. Include every ball type you play with (green, yellow, taped), day and evening light, and different grounds.
2. Extract frames: `ffmpeg -i clip.mp4 -vf fps=10 frames/%05d.jpg`. Keep motion-blurred and ball-in-flight frames: those are the hard cases the model must learn.
3. Annotate with CVAT, Label Studio or Roboflow free tier (all free). Rules: box the whole visible ball including blur streak; skip the ball only if fully hidden; do not box a ball partly behind the bat unless over half is visible.
4. Split by MATCH, not by frame: test frames must come from a match or ground not in train/val. Otherwise validation will look better than reality.
5. Aim for 1,500+ ball annotations to start; add more where the model misses.

## Train, validate, export
```
pip install -r requirements.txt
python train.py --epochs 100 --imgsz 640
python validate.py
python export.py runs/detect/train/weights/best.pt 640
```
Upload the `.onnx` in the app: Models page. Check recall on the ball class on your test split, and test on a phone in a real net session, before trusting any alert. Training needs a GPU; Google Colab's free tier works but its availability is not guaranteed.
