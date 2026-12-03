export interface ConnectedSolanaWallet {
  providerName: string;
  publicKey: string;
}

declare global {
  interface Window {
    solana?: {
      isPhantom?: boolean;
      isSolflare?: boolean;
      isBackpack?: boolean;
      publicKey?: { toString(): string };
      connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString(): string } }>;
      disconnect: () => Promise<void>;
    };
    solflare?: {
      isSolflare?: boolean;
      publicKey?: { toString(): string };
      connect: () => Promise<boolean>;
      disconnect: () => Promise<void>;
    };
  }
}

export function detectSolanaProvider(): { name: string; provider: any } | null {
  if (typeof window === 'undefined') return null;
  if (window.solana?.isPhantom) return { name: 'Phantom', provider: window.solana };
  if (window.solflare?.isSolflare) return { name: 'Solflare', provider: window.solflare };
  if (window.solana) return { name: window.solana.isBackpack ? 'Backpack' : 'Solana Wallet', provider: window.solana };
  return null;
}

export async function connectSolanaWallet(): Promise<ConnectedSolanaWallet> {
  const detected = detectSolanaProvider();
  if (!detected) {
    throw new Error('No Solana wallet extension found. Install Phantom or Solflare to connect.');
  }
  const resp = await detected.provider.connect();
  const pk = resp?.publicKey?.toString?.() || detected.provider.publicKey?.toString?.();
  if (!pk) throw new Error('Wallet connected but no public key was returned.');
  return { providerName: detected.name, publicKey: pk };
}

export async function disconnectSolanaWallet(): Promise<void> {
  const detected = detectSolanaProvider();
  if (detected?.provider?.disconnect) {
    await detected.provider.disconnect();
  }
}

export function jupiterSwapUrl(mint: string): string {
  return `https://jup.ag/swap/SOL-${encodeURIComponent(mint)}`;
}

export function solscanTokenUrl(mint: string): string {
  return `https://solscan.io/token/${encodeURIComponent(mint)}`;
}

export function solscanTxUrl(txHash: string): string {
  return `https://solscan.io/tx/${encodeURIComponent(txHash)}`;
}
