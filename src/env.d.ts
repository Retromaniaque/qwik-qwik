/// <reference types="svelte" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** JSON list of ICE servers (TURN relays), set at build time. Optional. */
  readonly VITE_ICE_SERVERS?: string;
}
