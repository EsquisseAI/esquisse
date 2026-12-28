# Models and agents

[All guides](index.md) · [Open Esquisse](https://esquisse.top)

## Model catalog

**Models → Model Catalog** compares 29 variants using a dated [Artificial Analysis](https://artificialanalysis.ai/models) snapshot. Sort by Intelligence Index, AA-Briefcase Elo, AA-Omniscience hallucination rate, cost, time or output tokens per Index task, or output speed. Select two variants to preview the same prompt in Playground. A dash marks missing data for that variant and effort. Benchmark task costs are separate from Esquisse pricing.

The snapshot in `lib/aa-benchmarks.json` uses each catalog ID including reasoning effort. Match the exact release and effort on the linked AA model pages when refreshing. Keep one Index version across rows. Use the overall Briefcase Elo, the Omniscience hallucination fraction multiplied by 100, weighted total cost in USD, task seconds divided by 60, total output tokens including reasoning, and headline output speed in tokens per second. Preserve missing fields as null and round only for display. Token rates have their own reference date in `lib/language-models.ts`.

## Playground and Régie

**Models → Playground** opens Agent chat with writing prompts and studio shortcuts. Classic chat offers a focused composer. Both modes support model selection, attachments and request previews. Use the toggle beside Playground to switch between the full sidebar and its icon rail. Under Folders, create a folder, then use the folder icon beside a discussion to move it. Folders and discussion history are available while the Playground page is open. Trying a catalog model opens Classic chat with that model selected.

**Agentic → Régie** opens the agent workspace. Use Projects to organize chats and Skills to add a workflow to your brief. Open Memory in the sidebar to save a note, import a TXT or Markdown file, or reuse a note in chat. Memories are stored in the current browser.

Under **Connectors**, explore the app catalog or save a custom MCP endpoint. My connectors distinguishes saved entries from authorized accounts. To enable account authorization, configure the server-side Pipedream settings in `.env.example`.

## Connect an MCP client

**MCP → CLI** provides a setup prompt for an existing MCP-enabled terminal agent. Copy it into the agent on the same computer as the local Studio. No separate Esquisse download is required. **MCP → Other** gives the Streamable HTTP URL at `/api/mcp` for manual configuration.

The stateless `create_draft` tool accepts a type (image, video, speech or music) and a prompt of up to 2,000 characters. It returns an editable Studio link containing the prompt. Anyone with the link can read the prompt. This tool has no account access and never submits a generation. A hosted deployment needs its own `ESQUISSE_PUBLIC_ORIGIN` set to the HTTPS origin. ChatGPT, Claude and Grok Bot need a reachable endpoint and permission to add a connector. Use **Try with a prompt** for a manual handoff from a local Studio.

## Compare responses

**Playground → Battle** compares two models side by side. Type @ to choose each contender, send a shared prompt, then vote on the replies. Each follow-up includes that contender’s own earlier answers. The first live request prompts for an OpenRouter key. Both requests use your OpenRouter account. The key, conversation and votes stay in tab memory until you leave the Playground.

Choose **+ → Add files** for TXT, Markdown, CSV or JSON attachments up to 15 MB each. Choose Chat or Agent for the duel. The task menu offers Auto, Text, Code and Web Search, with **Model** beside it to edit either contender. The starters below the composer help you plan a mission, automate a task or compare answers to a question. Web Search runs a search for each contender through OpenRouter.
