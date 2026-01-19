"use client";

import { ReactNode } from "react";
import { WagmiProvider, createConfig, http } from "wagmi";
import { injected, walletConnect } from "wagmi/connectors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { monad } from "@/config/monad";

const queryClient = new QueryClient();

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "";

/**
 * IMPORTANT:
 * - Config is created ONCE (module scope)
 * - Only Monad is included
 * - ssr: true prevents hydration mismatch
 */
const wagmiConfig = createConfig({
  chains: [monad],
  ssr: true,

  connectors: [
    injected({
      shimDisconnect: true,
    }),
    walletConnect({
      projectId,
      showQrModal: true,
      metadata: {
        name: "BankNote dApp (Monad)",
        description: "Stake bNote on Monad",
        url: "https://bnotepls.vercel.app",
        icons: ["https://walletconnect.com/walletconnect-logo.png"],
      },
    }),
  ],

  transports: {
    [monad.id]: http(monad.rpcUrls.default.http[0]),
  },
});

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig} reconnectOnMount={false}>
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    </WagmiProvider>
  );
}
