import * as webaudio from "@strudel/webaudio";
import type { SoundEntry } from "../pack.ts";

// This function runs inside the offline frame's own AudioWorkletGlobalScope.
// Superdough 1.3.0 sends frames to the first oscillator and only a cache
// key to the next ones. Decoding the file doesn't mean the processor has
// received those frames yet. Acknowledge the real initialization, including
// reuse from the voice pool, before the next trigger or rendering quantum.
function reportReady() {
  type Oscillator = {
    table?: ArrayLike<unknown>;
    port: MessagePort;
    initialize(payload?: { key?: string }): void;
  };
  type Processor = new (...args: never[]) => Oscillator;
  const scope = globalThis as unknown as { registerProcessor(name: string, processor: Processor): void };
  const register = scope.registerProcessor.bind(scope);
  scope.registerProcessor = (name, Processor) => {
    if (name !== "wavetable-oscillator-processor") return register(name, Processor);
    register(
      name,
      class extends Processor {
        override initialize(payload?: { key?: string }) {
          super.initialize(payload);
          if (payload?.key && this.table?.length) this.port.postMessage("oak-table-ready");
        }
      },
    );
  };
}

function ready(source: AudioWorkletNode) {
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      source.port.removeEventListener("message", heard);
      source.removeEventListener("processorerror", failed);
      if (error) reject(error);
      else resolve();
    };
    const failed = () => finish(new Error("Wavetable initialization failed."));
    const heard = (event: MessageEvent) => {
      if (event.data === "oak-table-ready") finish();
    };
    const timer = setTimeout(() => finish(new Error("Wavetable initialization timed out.")), 5000);
    source.addEventListener("processorerror", failed);
    source.port.addEventListener("message", heard);
    source.port.start();
  });
}

/** One isolated offline render per frame. Run after prebake and before initAudio.
 * No changes to the learner's live context or the worklet's synthesis. */
export async function prepareOfflineTables(ctx: OfflineAudioContext) {
  const sounds = new Set(Object.values(webaudio.soundMap.get() as Record<string, SoundEntry>));
  const tables = [...sounds].filter((sound) => sound.data?.type === "wavetable");
  if (!tables.length) return;
  const url = URL.createObjectURL(new Blob([`(${reportReady.toString()})();`], { type: "text/javascript" }));
  try {
    await ctx.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  for (const entry of tables) {
    const trigger = entry.onTrigger;
    entry.onTrigger = async (...args) => {
      const handle = (await trigger(...args)) as { nodes?: { source?: AudioWorkletNode[] } } | undefined;
      const source = handle?.nodes?.source?.[0];
      if (!source) throw new Error("Missing wavetable voice.");
      await ready(source);
      return handle;
    };
  }
}
