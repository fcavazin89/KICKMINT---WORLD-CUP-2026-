import { useReadContract } from "wagmi";
import { ERC6551_REGISTRY_ADDRESS, ERC6551_REGISTRY_ABI, ERC6551_ITEM_ABI } from "../abis/erc6551";
import { KICKMINT_CONTRACT_ADDRESS } from "../config/web3";

const SEPOLIA_CHAIN_ID = BigInt(11155111);
const ITEMS_CONTRACT = "0x0000000000000000000000000000000000000000";
const CAPTAIN_ARMBAND_TOKEN_ID = BigInt(99);

export function useStickerInventory(tokenId: number) {
  const { data: tbaAddress } = useReadContract({
    address: ERC6551_REGISTRY_ADDRESS,
    abi: ERC6551_REGISTRY_ABI,
    functionName: "account",
    args: [SEPOLIA_CHAIN_ID, KICKMINT_CONTRACT_ADDRESS, BigInt(tokenId)],
  });

  const { data: armbandBalance } = useReadContract({
    address: ITEMS_CONTRACT,
    abi: ERC6551_ITEM_ABI,
    functionName: "balanceOf",
    args: tbaAddress ? [(tbaAddress as `0x${string}`), CAPTAIN_ARMBAND_TOKEN_ID] : undefined,
    query: { enabled: !!tbaAddress && tbaAddress !== "0x0000000000000000000000000000000000000000" },
  });

  return {
    tbaAddress: tbaAddress as `0x${string}` | undefined,
    hasCaptainArmband: Number(armbandBalance || 0) > 0,
  };
}
