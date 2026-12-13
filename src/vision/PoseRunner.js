import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
/** MediaPipe Pose Landmarker (VIDEO mode). Runs on the main thread, throttled by the pipeline:
 *  tasks-vision does not support ES-module workers reliably. Needs a user-installed .task model. */
export class PoseRunner {
  async load(buffer) {
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe');
    const make = delegate => PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: new Uint8Array(buffer), delegate }, runningMode: 'VIDEO', numPoses: 2 });
    try { this.lm = await make('GPU'); this.delegate = 'GPU'; } catch { this.lm = await make('CPU'); this.delegate = 'CPU'; }
  }
  detect(video, tSec) { return this.lm.detectForVideo(video, tSec * 1000).landmarks; }
  dispose() { this.lm?.close(); }
}
