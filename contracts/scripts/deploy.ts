import { ethers } from "hardhat";
import { writeFileSync } from "fs";
import { join } from "path";

async function main() {
  console.log("Deploying KickMintAlbumFactory...");
  const Factory = await ethers.getContractFactory("KickMintAlbumFactory");
  const factory = await Factory.deploy();
  await factory.waitForDeployment();
  const factoryAddress = await factory.getAddress();
  console.log(`✅ KickMintAlbumFactory deployed to: ${factoryAddress}`);

  console.log("Deploying KickMintMarketplace...");
  const Marketplace = await ethers.getContractFactory("KickMintMarketplace");
  const marketplace = await Marketplace.deploy(factoryAddress);
  await marketplace.waitForDeployment();
  const marketplaceAddress = await marketplace.getAddress();
  console.log(`✅ KickMintMarketplace deployed to: ${marketplaceAddress}`);

  const deployments = {
    albumFactory: factoryAddress,
    marketplace: marketplaceAddress,
  };

  const deploymentsPath = join(__dirname, "..", "deployments", "sepolia.json");
  writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2));
  console.log(`\n📄 Deployments saved to contracts/deployments/sepolia.json`);
  console.log(deployments);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
