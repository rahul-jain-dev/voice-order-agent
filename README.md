# Wholesale Voice Agent

Retailers can build and confirm a demo wholesale order by speaking Hindi, English or Hinglish. All brands, prices and stock are synthetic.

## Technology stack

Next.js (App Router), React, TypeScript, Tailwind CSS, Zod, and the Google GenAI SDK with Gemini Live 1. The browser uses AudioWorklet for microphone capture and Web Audio for streaming playback. Cart state lives in memory, and the browser generates PDF and CSV exports locally.

## Local setup

Use Node.js 22.18 or newer, npm, a Gemini Developer API key with Gemini Live 1 access, and a current browser with a microphone.

1. Run `npm ci` from the project root to install the locked dependencies.
2. If you need to configure a key, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` there. The key is used only by the server. In Vercel, set the server-side `ALLOWED_ORIGINS` variable to a comma-separated list of exact origins (no paths or trailing slash), such as `https://voice-order-agent-nu.vercel.app`.
3. Run `npm run dev` and open the localhost URL shown in the terminal. Select **Start conversation** and allow microphone access. Speak after the app shows **Listening**.
4. To run the production build locally, use `npm run build` and then `npm start`.

## Architecture

- `src/app/api/live-token/route.ts` mints a single-use Gemini token only for exact origins listed in the server-side `ALLOWED_ORIGINS` variable. Same-origin localhost requests are also allowed in development. Responses disable caching. The browser has one minute to open a session; the token expires ten minutes after issuance.
- `src/voice/` connects to `gemini-live-1` using the Google GenAI SDK and the Gemini Developer API's `v1beta` BidiGenerateContent WebSocket. An AudioWorklet streams mono PCM in 40 ms chunks tagged with the browser's input sample rate. Web Audio queues Gemini's 24 kHz PCM output and clears queued audio on interruption.
- `src/catalogue/` contains 36 variants across staples, edible oils, detergents, soaps, shampoos and packaged foods. Search accepts Hindi and Hinglish aliases, English names, brands, SKUs and pack sizes. The result reports ambiguity even when the display limit hides some matches.
- `src/orders/session.ts` validates tool arguments with Zod, checks SKU and stock, calculates money in integer paise, applies multi-product additions atomically, and replays duplicate Gemini call IDs without changing the order again.
- The live order panel lists packs, SKUs, quantities, prices, totals and order status after successful tool calls. Edits invalidate a previous review. A nonempty draft requires a fresh review and either an explicit spoken confirmation from a completed retailer caption after the agent's readback or a click on **Confirm demo order** in the panel. A confirmed order cannot be edited.
- Confirmed orders have a unique demo reference and confirmation time. Choose **Download PDF** or **Download CSV** before selecting **Start new order**. Both files are generated in the browser from the confirmed order's integer-paise amounts. They are demo wholesale orders, not GST invoices or proof of payment. Export timestamps use UTC, and the panel shows India Standard Time.
- The voice monitor displays real microphone and playback levels. Listening and speaking indicators use the browser audio graph and Gemini session events. The microphone indicator can also react to other nearby sounds.

Google documents this model, transport, token flow and PCM format in the [Gemini Live 1 model reference](https://aistudio.google.com/docs/models/gemini-live-1), [ephemeral token guide](https://aistudio.google.com/docs/live-api/ephemeral-tokens) and [Live API capabilities guide](https://aistudio.google.com/docs/live-api/capabilities). The app pins [Google GenAI SDK 3.12.0](https://github.com/googleapis/js-genai/releases/tag/v3.12.0). Its [WebSocket implementation](https://github.com/googleapis/js-genai/blob/v3.12.0/src/live.ts) still logs an older `v1alpha` warning for ephemeral tokens, while the configured `v1beta` is the version in Google's current token guide. Confirm token minting and connection together with a real key.

## Agent tools

The [system instructions](src/voice/config.ts) define the multilingual order flow and require explicit consent. The [Gemini tool declarations](src/voice/order-declarations.ts) describe the arguments and actions available to the model.

| Tool | Behavior |
| --- | --- |
| `search_products` | Finds matching products and pack variants with demo price and stock. |
| `add_to_cart` | Adds quantities across one or more SKUs. A failed line rejects the whole batch. |
| `update_cart_quantity` | Sets the total quantity for an existing cart line. |
| `remove_from_cart` | Removes a SKU from the draft. |
| `get_cart` | Returns the current order status, lines and exact totals. |
| `review_order` | Prepares the current draft for readback and explicit approval. |
| `confirm_order` | Confirms the current reviewed draft after explicit consent. |

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

With a configured Gemini project and a microphone, check:

- Ask “बासमती चावल के कौन से पैक हैं?”, “What does a 10 kg bag of atta cost?” and “Sunflower oil ka 5 litre pack hai?” Verify spoken responses, both caption streams and pack-specific results. Ask about a product outside the catalogue to check the no-match response.
- Ask for “10 neem sabun” and check that the agent asks you to choose between 75 g and 125 g. Then request the 75 g soap and two 80 g glucose biscuit packs together. Verify both cart lines.
- Say “10 nahi, 12 kar do” for the soap, then “2 aur” and check that the panel shows 12 and then 14. Ask to remove the biscuits and check the new total.
- Request 5 litre mustard oil or a quantity beyond the stock shown by search. Verify that no unavailable line is added and that the agent asks before substituting a product or changing a quantity.
- Ask the agent to review the order. Check each pack and quantity against the panel and verify the exact total. Give a correction or vague assent and verify the order remains a draft. After a fresh review, say “confirm order”, “order confirm karo”, or “ऑर्डर कन्फर्म करो”. Verify the panel switches to **Confirmed**. If the service does not send a completed retailer caption in time, repeat the phrase or confirm using the reviewed order panel.
- Speak while the agent is replying and verify that playback stops when Gemini reports the interruption.
- End during connection and during a response. Verify the browser releases the microphone. Start again and check that a fresh session opens. Deny microphone permission and then allow it and retry.
- Disconnect the network during a session, and check the rate-limit message if the Gemini project quota is reached. Each failure should leave the app ready for a manual retry.

## Limitations

Gemini handles voice activity, language detection, replies and captions. Spoken approval uses a short set of explicit phrases and depends on a completed retailer caption. Input transcription can arrive independently of model output and tool calls, so use the panel if Gemini calls the confirmation tool before the caption completes. Microphone audio is sent to Gemini during a live session. The order stays visible after the conversation ends and resets when a new conversation starts or the page reloads. Confirmation records a demo order in memory. Stock is scoped to each conversation and is never reserved across sessions. The app is configured for local use. Public deployment requires rate limiting and usage protection.
