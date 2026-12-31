# Real-device testing checklist (Milestone 8)

Nothing below has been run by the developer of this code; each item needs a person with a phone. Record results, do not assume them.

## Setup
- Deploy `dist/` over HTTPS (Vercel free tier) or use `npx localtunnel`. Camera needs HTTPS.
- Install the app (Add to Home Screen). Open once ONLINE, tap Start AI once so the wasm runtimes and models are cached. Then enable airplane mode and confirm it still starts.

## Per device (Android Chrome, iPhone Safari; test separately)
1. Camera: rear camera chosen? Actual resolution / fps shown in the status bar vs. requested?
2. Calibration: do overlay lines sit on the real creases after tapping 4 corners? Rotate the phone: still aligned?
3. Inference: note inf/s and ms in the HUD at rest and after 10 minutes (thermal throttling). Does "throttled" appear?
4. Recording: Review an incident (use Flag incident). Does the video play across the segment boundary? Is frame stepping smooth? Use Sync +/- to align; note the typical offset.
5. Storage: how large is a clip? Does persistence survive closing the app?
6. Foreground only: lock/unlock the phone: does recording continue? (Expect no.)
7. Battery: percent per 30 minutes with the screen on.

## Accuracy (only after training a model)
- Film 100+ deliveries in a real net session from the umpire position. For each rule engine record: hits, misses, false alarms, inconclusive rate. Publish these before relying on any alert.
- Wicket thresholds (`StumpsDetector.js`): tune possibleThr/brokenThr with real knocks, including ball-hit-pad shaking the stumps (must NOT trigger).
- Wide and no-ball engines need a side-on camera. Verify the camera-too-end-on warning appears if you film from behind.

## Two-device link, delivery detection and speed (added later; all untested on real hardware)
1. Pair: camera phone taps "This is the camera", admin taps "This is the admin". Does the QR scan work? If not, does the pasted code work? Same Wi-Fi vs hotspot vs mobile data: note which connect.
2. Remote calibration: tap four corners on the admin; check the returned overlay against the real markings on the ground.
3. Delivery detection: for 30 deliveries count automatic detections vs balls actually bowled (misses, false triggers).
4. Speed: with a radar gun or two timing gates, type the reference in History > "Radar or gate reading" for 50+ deliveries; read the average error. Do not rely on speeds until that number is acceptable for you.
5. Admin review: open an incident from the admin. Does the clip transfer? How long does it take?
