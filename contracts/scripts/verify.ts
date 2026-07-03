import { run } from "hardhat";
import { readFileSync } from "fs";
import { join } from "path";

async function main() {
  const deploymentsPath = join(__dirname, "..", "deployments", "sepolia.json");
  const deployments = JSON.parse(readFileSync(deploymentsPath, "utf8"));

  console.log("Verifying KickMintAlbumFactory...");
  await run("verify:verify", {
    address: deployments.albumFactory,
    constructorArguments: [],
  });

  console.log("Verifying KickMintMarketplace...");
  await run("verify:verify", {
    address: deployments.marketplace,
    constructorArguments: [deployments.albumFactory],
  });

  console.log("✅ Both contracts verified on Etherscan Sepolia");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
