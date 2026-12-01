// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @dev TEST ONLY: a pool that lends tokens and requires repayment in the same transaction (flash loan).
contract FlashLenderMock {
    IERC20 public immutable token;

    constructor(IERC20 t) { token = t; }

    function flashLoan(uint256 amount, address borrower) external {
        uint256 before = token.balanceOf(address(this));
        require(token.transfer(borrower, amount), "transfer");
        FlashClaimAttacker(borrower).onFlashLoan(amount);
        require(token.balanceOf(address(this)) >= before, "not repaid");
    }
}

interface IClaimable { function claimRewards() external; }

/// @dev TEST ONLY: borrows, claims in the same transaction and repays.
contract FlashClaimAttacker {
    IERC20 public immutable token;
    FlashLenderMock public immutable lender;

    constructor(IERC20 t, FlashLenderMock l) { token = t; lender = l; }

    function attack(uint256 amount) external { lender.flashLoan(amount, address(this)); }

    function onFlashLoan(uint256 amount) external {
        require(msg.sender == address(lender), "only lender");
        IClaimable(address(token)).claimRewards();
        require(token.transfer(address(lender), amount), "repay");
    }
}
