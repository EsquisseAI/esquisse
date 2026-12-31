# Video and audio

[All guides](index.md) · [Open Esquisse](https://esquisse.top)

## Video creation and motion

Choose a model directly from **Video → Models**. **HappyWan** opens the live Studio controls at `/video?model=HappyWan`. The Esquisse account uses one ToAPIs connection. Open **Provider** for BYOK routing previews or follow **BYOK** to manage connected keys. HappyWan generation currently requires Esquisse. Selecting an external provider hides the paid action. **Use Esquisse** restores the quote without submitting anything. A verified private trial account spends its existing credit shared with Image. A paid Studio account sees the supplier estimate plus the Studio fee. A test wallet alone cannot submit real work.

Use References for text or mixed media and Frames for the first image, last image or both. Edit accepts one source video plus optional images and audio. Extend accepts one source video and up to nine additional reference videos. Choose 480p, 720p or 1080p and a duration of 2–45 seconds. Edit keeps the source duration. Input and output video seconds both count. The quote rounds the total input time up to the next whole second. Edit and Extend use the source aspect ratio.

Use the row below the prompt to adjust duration, aspect ratio, quality and sound. Drag the duration slider or use the arrow keys to change it by one second. Select **Batch size** with the minus and plus buttons for one to four videos. **Generate** displays the maximum price for the whole batch. Studio checks the full amount before submitting a separate task for each video. Up to four tasks can run at once. Check **My generations** for each video's progress and MP4 download. If a submission is unconfirmed, check that same task before starting another.

Studio accepts JPG, PNG, GIF or WebP up to 30 MB each, MP4 or MOV up to 50 MB each, and WAV or MP3 up to 15 MB each. Keep the combined request below 100 MB. Source clips require ffprobe on the Studio server. The Docker image includes it. Only Generate uploads selected files to ToAPIs. Studio stores completed videos privately.

Use **Create Video**, **Edit Video** and **Motion Control** to switch between the three video workspaces. Each keeps its own inputs and settings while you switch tabs. Reloading or leaving the video section clears unsaved drafts. Click the Motion Control banner to choose a model.

**Video → Create Video** offers three fictional models for local drafts. Select the banner to choose **Horizon Demo**, **Atlas Demo** or **Nova Demo**. Links to retired models open Horizon Demo. All three support References and Frames. Horizon Demo also supports Edit and Extend. Use **References** for mixed media, **Frames** for the opening and closing images, **Edit** for changes to a source video or **Extend** to plan a continuation. **My generations** opens first. Samples are labeled and appear when the history is empty or the sample filter is selected. Use the player menu to load a video as a reference, edit it or extend it. Hover a card or focus its controls with the keyboard. Touch screens show the actions directly. **Copy** restores the prompt, model, batch, settings and available reference files to the editor. This browser keeps references for up to eight recent submissions per account. Missing files must be attached again. **Rerun** asks for confirmation with the current price for one video. The private trial shows provider credits alongside dollars. **Delete** permanently removes a finished clip from Studio and keeps its billing record. Shared references remain available for other videos from the same batch. Sample removal applies to this browser only. **Preview draft** adds a local preview to **My generations** without sending a generation request. This tab sits first in all three video workspaces.

**Video → Motion Control** opens `/video?mode=motion`. Pick one of 12 built-in motions or add a playable 4–30 second MP4 or MOV up to 32 MB. The library combines Studio studies and [Pexels excerpts](../public/motion/credits.md). Trending ranks local selections. Latest shows the newest additions to the collection.

Choose **Motion transfer** for a new scene based on the movement, or **Objects swap** to describe a specific replacement. Add images from Assets or drop multiple files (JPG, PNG or WebP, 5 MB each, 40 MB in total). Seedance 2.5 supports up to 30 images and 1080p here. Flash supports 10 images and 720p. Review the instructions and media before confirming a paid fal request with a configured pilot account. Results and replay inputs stay in the current browser. Find them in **My generations** or **My renders → Enhanced**.

**Video → Edit Video** opens `/video/edit`. Choose **Edit Video → Make targeted changes** to open HappyWan in Edit mode. Add a source clip, describe the changes and review the estimate. Opening the shortcut never submits a job. For the other editing tools, drop a clip, choose one from Assets with Upload, or try a sample. Use **Before** to compare an export with its source. Results stay in the current browser under **My renders → Enhanced**. Download a copy before clearing browser data.

## Effects and upscaling

**Video → Effects** opens `/video/effects`. Open **More presets** to browse the examples, search or filter by category. Choose a character image or pause a video and use its current frame. Add an optional location and up to three products. Each preset adds motion instructions to the Seedance prompt. Review the settings and references before sending a paid request to fal. For local color filters on a video, choose FFmpeg. See [preview credits](../public/effects/credits.md).

**Video → Upscale** opens a dedicated workspace at `/video/upscale`. Drop a video, pick one from Assets or choose **Use source** in My generations. Select a model and resolution. FLUX.3 offers Precise or Creative enhancement and an optional prompt. Review paid requests before sending them to fal or choose local FFmpeg to export an MP4. Results appear in My generations and **My renders → Enhanced**. Video previews and the Upscale tool in Edit Video open this same workspace.

Create Video and Video Upscale share the same shot details panel. Toggle **Shot details** in the player to hide or show it. Built-in clips are marked **Esquisse · Sample shot** and appear under **Sample videos** in the filter.

## Local rendering

- Rendering is available on the local Studio server only. Install FFmpeg and ffprobe on its PATH with x264, x265, VP9, Opus and zscale support. Local input accepts MP4, MOV and WebM up to 150 MB, 10 minutes and 9 megapixels. Each render has a five-minute processing limit.
- Open a tool, then choose a video or click **Use source** on a gallery card. **All tools** keeps per-tool settings until you leave or reload. **Model → FFmpeg** opens local controls where available. Local tools support trimming, color, effects, freeze or loop, cropping, Lanczos scaling, color key, HDR conversion and frame interpolation. Color previews are approximate.
- Most local exports use MP4. Cutouts use transparent WebM. HDR offers 10-bit PQ in HEVC or ProRes MOV and a direct ZIP download of linear half-float EXR frames for short clips up to an estimated 160 MB. Device support for HEVC and ProRes varies.
- The [legacy editor](https://esquisse.top/video/edit?tool=edit) still opens Seedance 2.5 Edit. Add images and WAV or MP3 audio, mention them with @ and use **Draw** to attach an annotated frame as a reference. Draw to Video and Effects use image references. Extend offers a sequel or a prompt-guided prequel. Prequel uses reference generation and may not join the first frame exactly.
- Other fal options include H3 Max Reframe for expansion, FLUX.3, Topaz and ByteDance for upscale, SAM 3 and BiRefNet for subject selection and Video Depth Anything for depth maps. Live calls require the configured pilot account and server-side `FAL_KEY`. **Generate** opens a paid confirmation before sending media. Clips are limited to 32 MB and references to 40 MB in total. Keep the tab open and check fal history before retrying an interrupted request.

## Audio tools

**Audio → Text to Speech** offers a model picker, voice auditions, reference media and audio history. Generation calls the selected model through fal using the same server-side `FAL_KEY` and pilot-account access as the image studio. The public demo supports exploring the controls and voice previews. Recorded takes and settings are saved in the current browser.

The Audio panel can be resized with its right edge. Double-click to reset. Open a speech model from the Audio menu or Studio search.

- **Voice Change** opens a grid of playable ElevenLabs presets with age and gender filters. Choose **Create custom voice** to name a reference, upload an MP3 or WAV up to 11 MB or record for up to two minutes. Saving stores the recording in this browser under the current account. A confirmed conversion with that reference uses Chatterbox Speech to Speech. The second tile selects the original recording or video.
- **Translate** starts in English. Its language picker offers 18 targets for ElevenLabs and 30 for Seed Audio 1.5. Seed requires a 4–360 second MP4 or MOV with English or Chinese speech. The review dialog offers optional lip sync as a second paid request. If sync fails after dubbing, the Studio keeps the available dub.
- **SFX** starts with a video, an optional prompt, two sound effects and no music. Mirelo SFX 2.0 produces up to four variations, mixed with speech or with speech separate or excluded. The effect-only outputs are alternate soundtracks. Sonilo provides up to four background music options. Four music tracks use two requests. Each variation is billed separately. The source goes to fal storage after confirmation. **My projects** stores the video and generated tracks for synced playback, individual downloads and reuse.

The local Studio accepts files up to 32 MB. These three tools request confirmation before submitting to fal. The media picker shows uploads from this session and saved or liked video results from Audio in this browser. Language icons use [flag-icons](https://github.com/lipis/flag-icons) under its [MIT license](../public/audio-flags/LICENSE).

## Sharing and downloads

Use **…** or the arrow beside **Change Voice** to edit the selected clip. Local options adjust colour, overall lighting and pitch (requires FFmpeg with Rubber Band). AI voice conversion sends the extracted audio to ElevenLabs via fal and puts the returned track back on the video. Translation sends the video for dubbing. **Rerun** and **Regenerate** restore saved inputs for review when available. **Reuse** starts from the output.

**Share** can send a file through the system share sheet or download it if sharing is unavailable. A copied clip link only works in the same browser and account. **Publish** adds the clip to the signed-in profile’s local Shots after confirmation. It does not upload the clip publicly.
