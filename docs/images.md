# Images and editing

[All guides](index.md) · [Open Esquisse](https://esquisse.top)

## Start a draft

Choose a demo model to explore the simulator without a provider key. Download any images you want to keep. Guest storage can be temporary. Open **Image** to start a prompt. Use **+** to import a reference or **@** to reuse a character, location or prop. Choose a model to see its aspect ratios and pixel dimensions. In the simulator, **Auto** follows the first reference or uses a square canvas when you start from text.

The simulator can render one to four variations with adjustable detail, resolution and background. **2K** and **4K** resize the demo photograph or reference to 2048 or 3840 pixels on its longest edge. **Transparent** exports the sample bottle as a cutout or frames your imported artwork on a clear canvas, preserving any existing transparency. Choose PNG or WebP for transparent output. The **Generate** button shows the provider price or **Free demo**. Download individual files and receipts from **My renders**.

## Gallery and filters

![Image Studio with its prompt composer, reference and element pickers, model settings and upfront quote](../.github/image-studio-demo.png)

In Image Studio, **Filter** narrows the gallery by source, model, date range, favorites or downloads. Open **View** to switch between square tiles and masonry, group renders by date or adjust card size up to one image per row. The studio remembers your view settings in this browser.

## Work with a result

In **Image Studio**, hover over a result or use the three-dot menu on touch screens. Select the checkbox beside a date to select the whole day. Change **View → Split by date** to hide the dates. **Reference** attaches the result to your current draft. **Animate** opens Video Studio with the result as the first frame. Its arrow also offers the last frame or a video reference. Nothing is generated automatically.

Click a result for the full image, prompt, references available in this browser and generation details. **Recreate** restores the prompt and settings. **More actions** shows costs and the JSON receipt. **Resize** downloads a resized PNG.

**Edit** starts with the original model. Choose Muse or one of the three free demo models in the prompt bar. The price for one image updates in your display currency. Eligible trial edits show zero due. Confirm **Apply** to use the open render as the sole reference. The main draft stays separate. **Objects** finds subjects and portrait details in the browser. Hover over a thumbnail to preview the target, then select it. If the detector misses a detail, choose **+** and draw an area. The prompt includes the target and its bounds. The highlight is a preview and the model may also change nearby pixels. The model, instruction and areas stay in this tab for each render.

The six adjustment tools open in the viewer. They use local image processing with a 4096 px limit on the longer side. Compare the preview to the original, save a copy on this device or download the PNG. **Separate** exports color layers as a ZIP. Back returns to the same render.

## Saved work and imports

**My renders** shows Studio creations and saved edits. **My imports**, just below **Elements**, shows uploaded reference photos and imported media stored in this browser. Reusing a render as a reference keeps it in **My renders**. The media filters under **Tools** cover both imports and creations.

In the library, press `/` to search names, prompts, models and local dates. **Filter** combines type, one or more models, date range and liked status. Remove individual filters above the results. **View** remembers Square or Masonry, card size and grouping by date. Square cards can fit the full preview or crop it to fill the card. Saved music tracks appear alongside other audio in this browser.

In **My generations**, filter by model, date, likes or downloads and hide clips that failed to load. **View** changes the layout and card size. Select several clips to like them, add them to a folder, download a ZIP or move them to Trash. Favourites, folders and Trash are shared with **My renders**.

## Image models

[Image Studio feature inventory and regression checks](image-studio.md)

**Muse Image 2.0** has one active supplier in the local Image Studio. Open **Set up Muse** and sign in to the local pilot account. If there is no pilot yet, copy the displayed `ESQUISSE_MUSE_PILOT_USER_ID` line into `.env.local`. The existing local Nano pilot is used when the Muse ID is omitted. Keep keys on the server. Hosted demos and developer API keys cannot submit Muse jobs.

Image Studio restores the prompt, selected references and settings on reload in the same tab, separately for each account and guest. The draft uses session storage and reads images from the local reference library. No generation runs on reload. Type `@` or click a thumbnail to insert a reference at the cursor. Muse uses attachment order, starting at `@Image1`. The Studio normalizes capitalization when submitting. Removing an image updates remaining numbers and turns its mentions into `@Image?`. Replace or remove them before generating.

[ToAPIs](https://docs.toapis.com/docs/en/api-reference/images/muse-image-2/generation) accepts up to 20 reference images for Muse. [Meta](https://dev.meta.ai/docs/muse-image) accepts 10 directly. Studio limits encoded references to 2,000,000 base64 characters each and 8,000,000 total. Other Studio image models retain the four-image limit.

For Muse, select **Aspect ratio → Custom size**, enter the width and height in pixels, and choose **Apply size**. The swap button reverses the dimensions. Selecting a preset or Auto clears the custom size. The Studio checks [Meta's aspect ratio and pixel limits](https://dev.meta.ai/docs/muse-image) and sends the exact dimensions. [ToAPIs](https://docs.toapis.com/docs/en/api-reference/images/muse-image-2/generation) bills the 1K tier through 1,536 px on the longer side and 2K above that threshold. The server verifies the tier before issuing the quote.

Choose a supplier in `.env.local` and restart the dev server or rebuild for production. Only the supplier name is public.

- Set `NEXT_PUBLIC_MUSE_SUPPLIER=toapis` and add a server-side `TOAPIS_API_KEY` from [ToAPIs](https://toapis.com/dashboard/tokens). [Published prices](https://toapis.com/model-guide/muse-image-2) are $0.0048 per 1K image and $0.0072 per 2K image. Each output is a separate task. References are uploaded once per batch to ToAPIs and are accessible to anyone with their links. Auto selects the aspect ratio within the selected resolution.
- Set `NEXT_PUBLIC_MUSE_SUPPLIER=meta` (default) and add a server-side `META_MODEL_API_KEY` from [Meta](https://dev.meta.ai/api-keys). The [Meta price](https://dev.meta.ai/docs/pricing-rate-limits) is $0.01 per returned image. Auto lets Meta choose the size.

Confirm the batch total before sending the prompt and up to four ordered references. Use @Image1, @Image2 and so on. The Studio stores one to four PNG files. The supplier bills its account holder directly. Studio collects no fee for this pilot. Check the supplier dashboard for incomplete batches before retrying. The Studio never automatically resubmits an uncertain delivery or switches suppliers.

Esquisse Bloom, Esquisse Grain and Esquisse Ink are fictional models backed by the same local simulator. Studio prices and wallet estimates are illustrative. These three simulators incur no charges. Existing receipts retain their original model names. The legacy supplier adapters and research data remain in the repository, outside the active image catalog.

## Canvas

**Image → Canvas** and **Video → Canvas** open the same board library at `/canvas`. Boards and edits are shared between the two menus in the same browser and account. Create a board or start from a template. Double-click empty space or use **+** to add blocks. Connect a right port to another block, click a line to disconnect, and double-click a page to enter it. Drag the background to pan, scroll to zoom, press **0** to fit, or hold Shift while dragging to select multiple blocks.

- In **Add node**, press Enter to insert a Prompt. **References → Upload** selects a file from your device and adds it to the board and library. **References → Assets** opens the library with filters for images, video and audio. Image and Video each have their own generator. Audio includes Voiceover, Change Voice and Translate. Utilities includes LLM Assistant, Text and Sticky Note. Older boards retain existing pages, tables, comments, shapes and stickers.
- **LLM Assistant** accepts linked text and instructions. Paste a response manually or connect an OpenRouter key, choose a model and press **Run** to submit the text. Provider charges may apply. The editable response feeds connected nodes. The board saves instructions, model and response. The key stays in memory until you disconnect or leave the board.
- **Open studio** prepares a draft with the chosen model, connected prompts and compatible references. Image Studio accepts up to four images. Review the draft there before running it. Bring results back through **+ → Assets → Generations**. Ask Agent builds a local prompt, image and video sequence.
- **Voiceover** previews device voices when available and opens the script in Audio Studio. **Change Voice** adjusts speed and pitch together and renders a WAV block locally. **Translate** uses the browser's translator where supported. Edited translations can feed a connected Voiceover block.
- Boards and chat are stored in this browser under the current account or guest profile. **Share → Download board** includes the media and chat in a portable JSON file. Use **Import board** to open a separate copy. Live co-editing is unavailable.
- **Image → Inpaint** goes to Edit Image. Older direct links to Layers tools still work. The swap toolbar switches between Face Swap and Character Swap. Use the main Image menu for Upscale and Inpaint.

## Face swap

**Image → Face Swap** opens `/image/face-swap`. Choose a target photo and a face, or switch to **Character Swap** for a character and a scene. Switching tabs keeps the two images. Pick uploads or assets, drop files directly, or open a saved Layers project from **More options → Face Swap**. The manual overlay remains available in Layers.

Use **Model** below the swap button to choose Bloom, Grain or Ink. Both tabs remember your choice in this browser. The simulator previews the workflow without performing a real swap.

## Upscale

**Image → Upscale** opens `/upscale`. Drop files, use Upload Media to pick from your library or try the sample. Choose a thumbnail to switch sources. Reset restores the default settings. Compare the image with the original using the divider, download the result or find it in **My renders → Enhanced**.

- Upscale runs in this browser. Model names identify simulated profiles. No vendor model runs and no credits are spent. Image processing uses resampling, local sharpening and noise reduction. Face controls use a skin-tone heuristic. PNG output is limited to 8192 pixels per side and 32 megapixels.
- Video export uses browser playback and WebM recording with colour filters, up to 3840 pixels on the long edge. Keep the tab visible during export. The frame rate is a capture target and depends on playback performance. There is no AI frame interpolation.

## Layers and masks

**Image → Edit Image** opens Esquisse Layers. Choose a model before importing a PNG, JPEG or WebP, or use a sample. The prompt bar lets you change the model and preview edits for free. Prepare AI edit fills the prompt for review. Projects and favorites stay in this browser under the current account or guest profile.

- Layer Decomposition splits a layer or the visible image into 3–16 color groups (Standard) or brightness bands (Fast) at 1K, 1.5K or 2K. These local masks can include several objects sharing the same colors. Remove background uses a sampled color and tolerance.
- Detect text runs Tesseract locally in English and French. The worker and dictionaries load from the studio on first use. Local replacement paints over lines with sampled colors and works best on flat backgrounds. You can also add and edit text layers.
- Drag crop handles to trim or add transparent space. Angles gives a 2D perspective preview. Upscale profiles, skin enhancement, relighting, reference color matching and film effects use local filters. The named upscale profiles approximate the controls and do not call third-party engines. Local canvas output is limited to 4096 pixels per side.
- Use Select (V) to move a layer or Hand (H, or hold Space) to pan. Pen (D) and Shapes (R) draw on transparent layers. Eraser (E) masks the active layer. Click the tools to change colour, width or shape. Use Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z to undo and redo.
- Regional edit (M) and Lasso (L) select an area. Copy it to a layer or enter instructions. The editor sends the bounding rectangle for a model edit and clips the result to the selection locally. Escape clears the selection.
- The prompt's + opens Uploads, Image Generations and Liked. Attach up to three references beside the canvas. The simulator combines these into one input. To place an image directly on the canvas, use Layers → + → Choose asset.
- Layer actions include masks, duplication, renaming and PNG export. Download options include ZIP files with a PNG for each layer, including hidden layers, either trimmed to the visible pixels or positioned on the current canvas.
