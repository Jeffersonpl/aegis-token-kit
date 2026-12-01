require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// Your deployer key stays ONLY in your local .env (never commit it). See .env.example.
const pk = (process.env.DEPLOYER_PRIVATE_KEY || "").trim();
const accounts = /^0x[0-9a-fA-F]{64}$/.test(pk) ? [pk] : [];

module.exports = {
    solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 } } },
    networks: {
        localhost: { url: "http://127.0.0.1:8545" },
        sepolia: { url: process.env.SEPOLIA_RPC_URL || "https://rpc.sepolia.org", accounts, chainId: 11155111 },
        amoy: { url: process.env.AMOY_RPC_URL || "https://rpc-amoy.polygon.technology", accounts, chainId: 80002 },
        // Mainnets are intentionally NOT preconfigured. Adding one is a conscious decision — read DISCLAIMER.md.
    },
    etherscan: { apiKey: { sepolia: process.env.ETHERSCAN_API_KEY || "" } },
};
