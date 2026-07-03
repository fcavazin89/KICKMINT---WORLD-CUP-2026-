/**
 * Deploy KickMintAlbum with subscriptionId = 0 (local/pseudo-random mode)
 * buyPack() resolves immediately without VRF — good for testing the full flow.
 */
import { ethers } from "hardhat";

async function main() {
  console.log("Deploying KickMintAlbum in LOCAL MODE (subscriptionId = 0)...");
  console.log("buyPack() will resolve immediately with pseudo-random numbers.\n");

  const KickMintAlbum = await ethers.getContractFactory("KickMintAlbum");
  const contract = await KickMintAlbum.deploy(BigInt(0));
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`✅ KickMintAlbum (local mode) deployed to: ${address}`);
  console.log(`\n→ Update KICKMINT_CONTRACT_ADDRESS in frontend/config/web3.ts to: "${address}"`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
