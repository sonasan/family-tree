import React, { Component, Suspense, lazy } from "react";

/** Set while the page reloads to fetch the current version of the 3D village. */
const REOPEN_KEY = "samaj_reopen_3d";

function isReopening(): boolean {
  try {
    return sessionStorage.getItem(REOPEN_KEY) !== null;
  } catch {
    return false;
  }
}

/** The view to start in: 3D when the page was reloaded to open it, otherwise 2D. */
export function initialView(): "2d" | "3d" {
  return isReopening() ? "3d" : "2d";
}

async function serverIsUp(): Promise<boolean> {
  try {
    return (await fetch("/api/health", { cache: "no-store" })).ok;
  } catch {
    return false;
  }
}

/**
 * Every deploy renames the built files, so a tab opened before a deploy asks for a 3D file
 * that is gone. Reloading gets the new names. It is tried once, so it can never loop.
 */
async function loadTreeView3D() {
  try {
    const { TreeView3D } = await import("./TreeView3D.js");
    if (isReopening()) sessionStorage.removeItem(REOPEN_KEY);
    return { default: TreeView3D };
  } catch (err) {
    if (isReopening()) {
      sessionStorage.removeItem(REOPEN_KEY);
      throw err;
    }
    // Without a connection, a reload would lose the page that is still on screen.
    if (!(await serverIsUp())) throw err;
    sessionStorage.setItem(REOPEN_KEY, "1");
    window.location.reload();
    return new Promise<never>(() => {});
  }
}

// Three.js is large, so it only loads when someone opens the 3D village.
const TreeView3D = lazy(loadTreeView3D);

interface ErrorBoundaryProps {
  onBackTo2D: () => void;
  children: React.ReactNode;
}

/** Keeps the rest of the page working when the 3D village cannot load or draw. */
class Village3DErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center text-sm text-[#E6C687]"
      >
        <p className="max-w-md">
          The 3D village could not be opened. Check your connection and reload the page. If it still
          does not open, 3D graphics (WebGL) may be turned off in your browser.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl border border-[#D4942A]/50 bg-[#D4942A]/20 hover:bg-[#D4942A]/30 px-4 py-2 font-semibold text-[#F5CE75] cursor-pointer"
          >
            Reload page
          </button>
          <button
            type="button"
            onClick={this.props.onBackTo2D}
            className="rounded-xl px-4 py-2 font-semibold hover:bg-white/10 cursor-pointer"
          >
            Back to 2D tree
          </button>
        </div>
      </div>
    );
  }
}

type Village3DProps = React.ComponentProps<typeof TreeView3D> & { onBackTo2D: () => void };

export function Village3D({ onBackTo2D, ...treeProps }: Village3DProps) {
  return (
    <Village3DErrorBoundary onBackTo2D={onBackTo2D}>
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center text-sm text-[#E6C687]">
            Opening the 3D village…
          </div>
        }
      >
        <TreeView3D {...treeProps} />
      </Suspense>
    </Village3DErrorBoundary>
  );
}
