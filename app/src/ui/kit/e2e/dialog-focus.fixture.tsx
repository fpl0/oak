import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Dialog, Drawer } from "../Dialog.tsx";

function FocusExamples() {
  const [launcher, setLauncher] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [child, setChild] = useState<"nested" | "stacked" | null>(null);
  const [persistent, setPersistent] = useState(false);
  const prompt = (
    <Dialog open title="Details" onClose={() => setChild(null)}>
      <input data-autofocus aria-label="Detail" />
    </Dialog>
  );
  return (
    <>
      {launcher && (
        <button type="button" onClick={() => setDrawer(true)}>
          Launch drawer
        </button>
      )}
      {drawer && (
        <Drawer open title="Panel" onClose={() => setDrawer(false)}>
          <button type="button" onClick={() => setChild("nested")}>
            Open nested
          </button>
          <button type="button" onClick={() => setChild("stacked")}>
            Open stacked
          </button>
          <button
            type="button"
            onClick={() => {
              setLauncher(false);
              setDrawer(false);
            }}
          >
            Remove launcher
          </button>
          <button
            type="button"
            onClick={() => {
              history.pushState(null, "", "/practice");
              setDrawer(false);
            }}
          >
            Change page
          </button>
          {child === "nested" && prompt}
        </Drawer>
      )}
      {child === "stacked" && prompt}
      <button type="button" onClick={() => setPersistent(true)}>
        Launch persistent
      </button>
      <Dialog open={persistent} title="Reusable" onClose={() => setPersistent(false)}>
        <button type="button" onClick={() => setPersistent(false)}>
          Done
        </button>
        <button
          type="button"
          onClick={() => {
            history.pushState(null, "", "/practice");
            setPersistent(false);
          }}
        >
          Switch pages
        </button>
      </Dialog>
    </>
  );
}

export function mountFocusExamples(el: HTMLElement) {
  createRoot(el).render(
    <StrictMode>
      <FocusExamples />
    </StrictMode>,
  );
}
