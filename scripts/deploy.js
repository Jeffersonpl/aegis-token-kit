/**
 * Deploys AegisToken from scripts/token.config.json (copy token.config.example.json).
 *
 *   npx hardhat run scripts/deploy.js --network localhost
 *   npx hardhat run scripts/deploy.js --network sepolia
 *
 * Testnets and local networks deploy directly. Any other network (a real mainnet) refuses to deploy unless you set
 * I_AM_RESPONSIBLE=yes — because from that moment YOU are the issuer of a real asset. Read DISCLAIMER.md first.
 */
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const TEST_CHAINS = new Set([31337n, 11155111n, 80002n]); // hardhat, sepolia, polygon amoy

function loadConfig() {
    const own = path.join(__dirname, "token.config.json");
    const file = fs.existsSync(own) ? own : path.join(__dirname, "token.config.example.json");
    return { file, cfg: JSON.parse(fs.readFileSync(file, "utf8")) };
}

async function main() {
    const { ethers, network } = hre;
    const { chainId } = await ethers.provider.getNetwork();
    if (!TEST_CHAINS.has(chainId) && process.env.I_AM_RESPONSIBLE !== "yes") {
        throw new Error(
            `Network "${network.name}" (chainId ${chainId}) is not a testnet. Deploying here creates a real asset and ` +
            "you alone are responsible for it and for complying with your local laws. Read DISCLAIMER.md, then re-run " +
            "with I_AM_RESPONSIBLE=yes if you accept that.");
    }

    const [deployer] = await ethers.getSigners();
    const { file, cfg } = loadConfig();
    const owner = cfg.initialOwner || deployer.address;
    const toWei = (n) => ethers.parseUnits(String(n), 18);
    const args = [cfg.name, cfg.symbol, toWei(cfg.cap), toWei(cfg.initialSupply), owner, toWei(cfg.maxMintPerTx),
                  BigInt(cfg.periodDays) * 86400n, cfg.rewardBps];

    console.log(`Config:   ${path.basename(file)}`);
    console.log(`Network:  ${network.name} (chainId ${chainId})`);
    console.log(`Deployer: ${deployer.address}`);
    console.log(`Owner:    ${owner}`);

    const token = await ethers.deployContract("AegisToken", args);
    await token.waitForDeployment();
    console.log(`AegisToken deployed at ${token.target}`);

    const out = path.join(__dirname, "..", "deployments", `${network.name}.local.json`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify({ network: network.name, chainId: String(chainId), address: token.target,
        args: args.map(String), deployedAt: new Date().toISOString() }, null, 2));
    console.log(`Saved ${path.relative(process.cwd(), out)} (git-ignored). Point dapp/config.js at this address.`);
}

main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
