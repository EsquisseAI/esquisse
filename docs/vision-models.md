# Local vision models

Image Studio loads these Google MediaPipe model files from this installation. The browser runs detection on a reduced copy of the image. No external detection service receives the photo.

| File | Purpose | Source |
| --- | --- | --- |
| `efficientdet-lite0-v1.tflite` | Common objects and bounding boxes | [EfficientDet Lite0](https://developers.google.com/edge/mediapipe/solutions/vision/object_detector) · [int8 v1](https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite) |
| `selfie-multiclass-v1.tflite` | Portrait parts and background removal | [Selfie Multiclass](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter) · [float32 v1](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite) |

The repository’s MIT license covers the Studio code. Refer to the upstream terms for the models. Detection can miss small objects or group them together. Use a manual selection when needed.
