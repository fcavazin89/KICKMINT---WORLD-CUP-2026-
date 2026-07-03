import { Web3Auth } from "@web3auth/modal";
import { CHAIN_NAMESPACES, WEB3AUTH_NETWORK } from "@web3auth/base";
import { EthereumPrivateKeyProvider } from "@web3auth/ethereum-provider";

const clientId = "BE9cRL4twmk4Z2bqql92lvZThI1ZbTTxGqrejLA0_iH1HNywUQDedVo22bcjjlPVn0e4nbyLGjxEv6Y_LAlgWpc";

const chainConfig = {
  chainNamespace: CHAIN_NAMESPACES.EIP155,
  chainId: "0xaa36a7",
  rpcTarget: "https://rpc.ankr.com/eth_sepolia",
  displayName: "Ethereum Sepolia",
  blockExplorerUrl: "https://sepolia.etherscan.io",
  ticker: "ETH",
  tickerName: "Ethereum",
};

const privateKeyProvider = new EthereumPrivateKeyProvider({ config: { chainConfig } });

export const web3auth = new Web3Auth({
  clientId,
  web3AuthNetwork: WEB3AUTH_NETWORK.SAPPHIRE_DEVNET,
  privateKeyProvider,
});

export interface SmartAccountInfo {
  address: string;
  provider: any;
}

export async function initWeb3Auth(): Promise<SmartAccountInfo | null> {
  try {
    await web3auth.initModal();
    if (web3auth.connected) {
      const provider = await web3auth.connect();
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      return { address: accounts[0], provider };
    }
    return null;
  } catch (error) {
    console.error("Web3Auth init error:", error);
    return null;
  }
}

export async function loginWithWeb3Auth(): Promise<SmartAccountInfo | null> {
  try {
    const provider = await web3auth.connect();
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    return { address: accounts[0], provider };
  } catch (error) {
    console.error("Web3Auth login error:", error);
    return null;
  }
}

export async function logoutWeb3Auth(): Promise<void> {
  try {
    await web3auth.logout();
  } catch (error) {
    console.error("Web3Auth logout error:", error);
  }
}
