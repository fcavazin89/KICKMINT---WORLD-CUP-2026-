/**
 * set-subscription.ts
 * 
 * Runs AFTER you:
 *   1. Go to https://vrf.chain.link/
 *   2. Create a Subscription on Sepolia
 *   3. Add 0x8904f1CEe56a38E6EC1BfCAe2ae15881Ba71D621 as Consumer
 *   4. Fund with Sepolia LINK (https://faucets.chain.link/)
 *   5. Set SUBSCRIPTION_ID=<your_id> in contracts/.env
 * 
 * Then run:
 *   cd contracts
 *   npx hardhat run scripts/set-subscription.ts --network sepolia
 */

import { ethers } from "hardhat";
import * as dotenv from "dotenv";
dotenv.config();

const CONTRACT_ADDRESS = "0x8904f1CEe56a38E6EC1BfCAe2ae15881Ba71D621";

const ABI = [
  "function setSubscriptionId(uint64 newSubId) external",
  "function s_subscriptionId() view returns (uint64)",
  "function owner() view returns (address)",
];

async function main() {
  const subscriptionId = process.env.SUBSCRIPTION_ID;
  if (!subscriptionId || subscriptionId === "0") {
    throw new Error(
      "❌ Set SUBSCRIPTION_ID in contracts/.env first!\n" +
      "   Get it at https://vrf.chain.link/ on Sepolia"
    );
  }

  const [signer] = await ethers.getSigners();
  console.log(`🔑 Using wallet: ${signer.address}`);

  const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

  const owner = await contract.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`❌ Signer is not owner. Owner is ${owner}`);
  }

  const currentSubId = await contract.s_subscriptionId();
  console.log(`   Current subscription ID: ${currentSubId}`);
  console.log(`   New subscription ID:     ${subscriptionId}`);

  const tx = await contract.setSubscriptionId(BigInt(subscriptionId));
  console.log(`📡 Transaction sent: ${tx.hash}`);
  await tx.wait();

  const newSubId = await contract.s_subscriptionId();
  console.log(`✅ Subscription ID updated to: ${newSubId}`);
  console.log(`\n🎉 Now buyPack() will work! Make sure:`);
  console.log(`   - The contract is added as Consumer in the subscription`);
  console.log(`   - The subscription has enough LINK balance`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
