/**
 * Regression for a real flaw found in an earlier version of this contract: the yearly snapshot was taken lazily on
 * the first claim, so borrowing tokens, claiming and repaying in ONE transaction paid a reward on the loan.
 */
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const toWei = (n) => ethers.parseUnits(n.toString(), 18);
const YEAR = 365 * 24 * 60 * 60;

describe("AegisToken — flash loan on claim", function () {
    let token, owner, holder, lender, attacker;

    beforeEach(async function () {
        [owner, holder] = await ethers.getSigners();
        token = await (await ethers.getContractFactory("AegisToken")).deploy(
            "Example Token", "EXT", toWei(1_200_000_000), toWei(900_000_000), owner.address,
            toWei(10_000_000), YEAR, [500, 500, 500, 50, 50]);
        lender = await (await ethers.getContractFactory("FlashLenderMock")).deploy(token.target);
        attacker = await (await ethers.getContractFactory("FlashClaimAttacker")).deploy(token.target, lender.target);
        await token.transfer(lender.target, toWei(100_000_000));
        await token.transfer(holder.address, toWei(1000));
        await time.increase(YEAR + 1);
    });

    it("borrowing, claiming and repaying in one transaction earns nothing", async function () {
        await expect(attacker.attack(toWei(100_000_000))).to.be.reverted;
        expect(await token.balanceOf(attacker.target)).to.equal(0);
    });

    it("tokens received after the period start do not count for that period", async function () {
        await token.transfer(holder.address, toWei(9000));
        await token.connect(holder).claimRewards();
        expect(await token.balanceOf(holder.address)).to.equal(toWei(10_050)); // 5% of the 1000 only
    });

    it("a flash loan right BEFORE the period start leaves no trace either", async function () {
        const [, , fresh] = await ethers.getSigners();
        const t2 = await (await ethers.getContractFactory("AegisToken")).deploy(
            "Example Token", "EXT", toWei(1_200_000_000), toWei(900_000_000), owner.address,
            toWei(10_000_000), YEAR, [500]);
        const l2 = await (await ethers.getContractFactory("FlashLenderMock")).deploy(t2.target);
        const a2 = await (await ethers.getContractFactory("FlashClaimAttacker")).deploy(t2.target, l2.target);
        await t2.transfer(l2.target, toWei(1_000_000));
        await time.increase(YEAR - 60);
        // borrow + repay inside one block before the boundary: claim reverts (too early) so the whole tx reverts,
        // and a plain borrow/repay would leave the balance at 0 anyway — the checkpoint keeps the last value.
        await expect(a2.attack(toWei(1_000_000))).to.be.reverted;
        await time.increase(120);
        expect(await t2.claimableReward(a2.target)).to.equal(0);
        expect(await t2.claimableReward(fresh.address)).to.equal(0);
    });
});
