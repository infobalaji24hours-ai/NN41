import readline from "readline";
import path from "path";
import { pathToFileURL } from "url";

let llamaMod = null;
let llama = null;
let model = null;
let context = null;
let decisionGrammar = null;
let initPromise = null;

async function ensureInit(modelPath) {
  if (context) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const llamaEntryUrl = pathToFileURL(
      path.resolve(process.cwd(), "node_modules", "node-llama-cpp", "dist", "index.js")
    ).href;
    llamaMod = await import(llamaEntryUrl);
    llama = await llamaMod.getLlama({ gpu: false, build: "never" });
    model = await llama.loadModel({ modelPath });
    context = await model.createContext({
      contextSize: 1024,
      threads: 2,
      sequences: 1,
    });
    decisionGrammar = await llama.createGrammarForJsonSchema({
      type: "object",
      properties: {
        series: {
          enum: ["casement_60", "casement_70", "sliding_62", "sliding_88", "sliding_3track", "door_premium"],
        },
        cols: { type: "integer" },
        rows: { type: "integer" },
        primarySash: {
          enum: [
            "fixed",
            "slider_arrow_right",
            "slider_arrow_left",
            "slider_2s",
            "slider_3t_2p_mesh",
            "casement_right",
            "casement_left",
            "top_hung",
            "french_open",
          ],
        },
        topRowFixed: { type: "boolean" },
        widthMm: { type: "integer" },
        heightMm: { type: "integer" },
        trustedAgent: {
          enum: ["ocr_math", "dataset_memory", "geometry", "user_hint"],
        },
      },
      required: [
        "series",
        "cols",
        "rows",
        "primarySash",
        "topRowFixed",
        "widthMm",
        "heightMm",
        "trustedAgent",
      ],
    });
  })();

  return initPromise;
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

function reply(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const id = req.id;
  try {
    if (req.type === "init") {
      await ensureInit(req.modelPath);
      reply({ id, ok: true });
      return;
    }

    if (req.type === "decide") {
      await ensureInit(req.modelPath);
      const seq = context.getSequence();
      try {
        const session = new llamaMod.LlamaChatSession({
          contextSequence: seq,
          systemPrompt: req.systemPrompt,
        });
        const result = await session.prompt(req.prompt, {
          grammar: decisionGrammar,
          maxTokens: 160,
          temperature: 0.05,
        });
        reply({ id, ok: true, result });
      } finally {
        await seq.dispose();
      }
      return;
    }

    if (req.type === "ask") {
      await ensureInit(req.modelPath);
      const seq = context.getSequence();
      try {
        const session = new llamaMod.LlamaChatSession({
          contextSequence: seq,
          systemPrompt: req.systemPrompt,
        });
        const result = await session.prompt(req.prompt, {
          maxTokens: 180,
          temperature: 0.25,
        });
        reply({ id, ok: true, result });
      } finally {
        await seq.dispose();
      }
      return;
    }

    reply({ id, ok: false, error: "Unknown command" });
  } catch (err) {
    reply({ id, ok: false, error: err?.message || String(err) });
  }
});
