const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const toWei = (n) => ethers.parseUnits(n.toString(), 18);
const YEAR = 365 * 24 * 60 * 60;
const CAP = toWei(1_200_000_000);
const INITIAL = toWei(900_000_000);
const MAX_MINT = toWei(10_000_000);
const REWARDS = [500, 500, 500, 50, 50]; // 5% for 3 periods, 0.5% for 2

async function deploy(overrides = {}) {
    const [owner, alice, bob] = await ethers.getSigners();
    const o = { name: "Example Token", symbol: "EXT", cap: CAP, initial: INITIAL, owner: owner.address,
                maxMint: MAX_MINT, period: YEAR, rewards: REWARDS, ...overrides };
    const token = await (await ethers.getContractFactory("AegisToken"))
        .deploy(o.name, o.symbol, o.cap, o.initial, o.owner, o.maxMint, o.period, o.rewards);
    return { token, owner, alice, bob };
}

async function nextPeriod(n = 1) {
    await time.increase(YEAR * n + 1);
}

describe("AegisToken", function () {
    describe("deploy", function () {
        it("sets name, symbol, cap, initial supply and owner", async function () {
            const { token, owner } = await deploy();
            expect(await token.name()).to.equal("Example Token");
            expect(await token.symbol()).to.equal("EXT");
            expect(await token.cap()).to.equal(CAP);
            expect(await token.totalSupply()).to.equal(INITIAL);
            expect(await token.balanceOf(owner.address)).to.equal(INITIAL);
            expect(await token.owner()).to.equal(owner.address);
        });

        it("mints the initial supply to the chosen owner, not to the deployer", async function () {
            const [, alice] = await ethers.getSigners();
            const { token } = await deploy({ owner: alice.address });
            expect(await token.balanceOf(alice.address)).to.equal(INITIAL);
            expect(await token.owner()).to.equal(alice.address);
        });

        it("rejects a reward above 100%", async function () {
            await expect(deploy({ rewards: [10_001] })).to.be.revertedWithCustomError(
                await ethers.getContractFactory("AegisToken"), "RewardTooHigh");
        });

        it("rejects an initial supply above the cap", async function () {
            await expect(deploy({ initial: CAP + 1n })).to.be.reverted;
        });
    });

    describe("admin", function () {
        it("only the owner mints, within the per-call limit and the cap", async function () {
            const { token, alice } = await deploy();
            await expect(token.connect(alice).mint(alice.address, 1)).to.be.reverted;
            await expect(token.mint(alice.address, MAX_MINT + 1n)).to.be.revertedWithCustomError(token, "MintTooLarge");
            await expect(token.mint(alice.address, MAX_MINT)).to.emit(token, "AdminAction");
            expect(await token.balanceOf(alice.address)).to.equal(MAX_MINT);
        });

        it("cannot mint past the cap", async function () {
            const { token, alice } = await deploy({ initial: CAP - toWei(5) });
            await expect(token.mint(alice.address, toWei(6))).to.be.reverted;
        });

        it("pause blocks transfers and claims; unpause restores them", async function () {
            const { token, alice } = await deploy();
            await token.transfer(alice.address, toWei(100));
            await token.pause();
            await expect(token.connect(alice).transfer(token.target, 1)).to.be.reverted;
            await nextPeriod();
            await expect(token.connect(alice).claimRewards()).to.be.reverted;
            await token.unpause();
            await token.connect(alice).claimRewards();
            expect(await token.balanceOf(alice.address)).to.equal(toWei(105));
        });

        it("ownership transfer needs the new owner to accept (two steps)", async function () {
            const { token, owner, alice } = await deploy();
            await token.transferOwnership(alice.address);
            expect(await token.owner()).to.equal(owner.address);
            await token.connect(alice).acceptOwnership();
            expect(await token.owner()).to.equal(alice.address);
        });

        it("anyone can burn their own tokens", async function () {
            const { token, alice } = await deploy();
            await token.transfer(alice.address, toWei(10));
            await token.connect(alice).burn(toWei(4));
            expect(await token.balanceOf(alice.address)).to.equal(toWei(6));
        });
    });

    describe("rewards", function () {
        it("no claim before the first period ends", async function () {
            const { token, alice } = await deploy();
            await token.transfer(alice.address, toWei(100));
            await expect(token.connect(alice).claimRewards()).to.be.revertedWithCustomError(token, "TooEarly");
        });

        it("pays the period rate on the balance held at the period start, once per period", async function () {
            const { token, alice } = await deploy();
            await token.transfer(alice.address, toWei(1000));
            await nextPeriod();
            expect(await token.claimableReward(alice.address)).to.equal(toWei(50));
            await expect(token.connect(alice).claimRewards())
                .to.emit(token, "RewardClaimed").withArgs(alice.address, 1, toWei(50));
            await expect(token.connect(alice).claimRewards()).to.be.revertedWithCustomError(token, "AlreadyClaimed");
            expect(await token.claimableReward(alice.address)).to.equal(0);
        });

        it("follows the schedule and ends after the last period", async function () {
            const { token, alice } = await deploy();
            await token.transfer(alice.address, toWei(10_000));
            await nextPeriod(4); // period 4 → 0.5%
            expect(await token.rewardBpsForPeriod(4)).to.equal(50);
            await token.connect(alice).claimRewards();
            expect(await token.balanceOf(alice.address)).to.equal(toWei(10_050));
            await nextPeriod(2); // period 6 → over
            await expect(token.connect(alice).claimRewards()).to.be.revertedWithCustomError(token, "ProgramEnded");
        });

        it("a token with no reward program never pays", async function () {
            const { token, alice } = await deploy({ rewards: [] });
            await token.transfer(alice.address, toWei(10));
            await nextPeriod();
            await expect(token.connect(alice).claimRewards()).to.be.revertedWithCustomError(token, "ProgramEnded");
        });

        it("balanceAtTime refuses the future", async function () {
            const { token, alice } = await deploy();
            const now = await time.latest();
            await expect(token.balanceAtTime(alice.address, now + 1000)).to.be.revertedWithCustomError(token, "FutureTimestamp");
        });
    });
});
