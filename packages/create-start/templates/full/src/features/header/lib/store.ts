import { signOut as requestSignOut } from "@fransek/start/auth";
import { createStore } from "dharma-core/createStore";

export type HeaderState = {
  signingOut: boolean;
};

const initialState: HeaderState = {
  signingOut: false,
};

export const headerStore = createStore({
  initialState,
  actions: ({ set }) => ({
    /** Resolves to the failure, if any; a success leaves the reload to the caller. */
    signOut: async () => {
      set({ signingOut: true });
      const [error] = await requestSignOut();
      set({ signingOut: false });
      return error;
    },
  }),
});

export const { signOut } = headerStore.actions;
