import { mount, unmount } from "svelte";
import App from "./App.svelte";
import { createConsoleStore } from "./store.svelte.ts";
import type { ConsoleHost, Preferences, ViewSnapshot } from "./types.ts";

export interface MountedConsole {
  isAnimating: () => boolean;
  resetTutorial: () => void;
  render: (next: ViewSnapshot) => void;
  setPlayer: (index: number | null | undefined) => void;
  setAvatars: (avatars: string[]) => void;
  setPreferences: (prefs: Preferences) => Promise<boolean> | void;
  destroy: () => void;
}

export function mountConsole(
  target: HTMLElement,
  host: ConsoleHost | null = null,
): MountedConsole {
  const store = createConsoleStore(host);
  const instance = mount(App, { target, props: { store } });
  return {
    isAnimating: () => store.isAnimating(),
    resetTutorial: () => store.resetTutorial(),
    render: (next) => {
      void store.applyView(next);
    },
    setPlayer: (index) => store.setPlayer(index),
    setAvatars: (avatars) => store.setAvatars(avatars),
    setPreferences: (prefs) => store.setPreferences(prefs),
    destroy() {
      store.destroy();
      void unmount(instance);
    },
  };
}
