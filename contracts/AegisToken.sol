// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";
import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Checkpoints.sol";
import "@openzeppelin/contracts/utils/math/SafeCast.sol";

/**
 * @title AegisToken
 * @notice ERC-20 with a hard cap, pause, burn, two-step ownership and an optional holder-reward program paid per
 *         period (for example, once a year) on the balance each holder had at the exact moment the period started.
 *
 * @dev Why "balance at the period start" and not a snapshot taken on the first claim: a lazy snapshot is taken in the
 *      same transaction as the first claim, so an attacker can borrow tokens (flash loan), claim on the borrowed
 *      balance and repay — all atomically. Here every balance change is checkpointed by block timestamp and the reward
 *      reads the balance at the end of the last block BEFORE the period boundary. The past cannot be changed.
 *
 *      RESPONSIBILITY: this is a tool. Whoever deploys a token with it is solely responsible for that token, for how it
 *      is offered and for complying with the laws of their country (securities, tax, consumer protection, AML).
 *      See DISCLAIMER.md.
 */
contract AegisToken is ERC20, ERC20Capped, ERC20Burnable, ERC20Pausable, Ownable2Step, ReentrancyGuard {
    using Checkpoints for Checkpoints.Trace224;

    /// @notice Maximum amount the owner may mint in one call (limits damage from a compromised key).
    uint256 public immutable maxMintPerTx;
    /// @notice When the token was deployed; period N starts at deploymentTime + N * periodLength.
    uint256 public immutable deploymentTime;
    /// @notice Length of a reward period in seconds (e.g. 365 days).
    uint256 public immutable periodLength;

    /// @dev rewardBps[i] is the reward for period i+1, in basis points (500 = 5%). Empty = no reward program.
    uint16[] private _rewardBps;

    /// @notice Last period each address has claimed.
    mapping(address => uint256) public lastClaimedPeriod;

    mapping(address => Checkpoints.Trace224) private _balanceHistory;

    event AdminAction(string action, address indexed by, bytes data);
    event RewardClaimed(address indexed holder, uint256 indexed period, uint256 amount);

    error FutureTimestamp();
    error MintTooLarge();
    error TooEarly();
    error ProgramEnded();
    error AlreadyClaimed();
    error NoBalanceAtPeriodStart();
    error RewardTooHigh();

    constructor(
        string memory name_,
        string memory symbol_,
        uint256 cap_,
        uint256 initialSupply_,
        address initialOwner_,
        uint256 maxMintPerTx_,
        uint256 periodLength_,
        uint16[] memory rewardBps_
    ) ERC20(name_, symbol_) ERC20Capped(cap_) {
        require(initialOwner_ != address(0), "owner is zero");
        require(periodLength_ > 0, "period is zero");
        for (uint256 i = 0; i < rewardBps_.length; i++) {
            if (rewardBps_[i] > 10_000) revert RewardTooHigh();
        }
        maxMintPerTx = maxMintPerTx_;
        deploymentTime = block.timestamp;
        periodLength = periodLength_;
        _rewardBps = rewardBps_;
        _transferOwnership(initialOwner_);
        if (initialSupply_ > 0) _mint(initialOwner_, initialSupply_);
    }

    // ─────────────────────────────── admin ───────────────────────────────

    function pause() external onlyOwner {
        _pause();
        emit AdminAction("pause", _msgSender(), "");
    }

    function unpause() external onlyOwner {
        _unpause();
        emit AdminAction("unpause", _msgSender(), "");
    }

    function mint(address to, uint256 amount) external onlyOwner {
        if (amount > maxMintPerTx) revert MintTooLarge();
        require(to != address(0), "mint to zero");
        _mint(to, amount);
        emit AdminAction("mint", _msgSender(), abi.encode(to, amount));
    }

    // ─────────────────────────────── balance history ───────────────────────────────

    /// @notice Balance of `account` at the end of the last block strictly before `timestamp`.
    function balanceAtTime(address account, uint256 timestamp) public view returns (uint256) {
        if (timestamp > block.timestamp) revert FutureTimestamp();
        if (timestamp == 0) return 0;
        return _balanceHistory[account].upperLookupRecent(SafeCast.toUint32(timestamp - 1));
    }

    /// @notice The balance that counts for the reward of `period`: the one held when the period started.
    function balanceAtPeriodStart(address account, uint256 period) public view returns (uint256) {
        return balanceAtTime(account, deploymentTime + period * periodLength);
    }

    // ─────────────────────────────── rewards ───────────────────────────────

    /// @notice Current period (0 = the first period has not ended yet).
    function currentPeriod() public view returns (uint256) {
        return (block.timestamp - deploymentTime) / periodLength;
    }

    /// @notice Reward for `period` in basis points (0 if there is none).
    function rewardBpsForPeriod(uint256 period) public view returns (uint16) {
        if (period == 0 || period > _rewardBps.length) return 0;
        return _rewardBps[period - 1];
    }

    /// @notice Number of periods with a reward.
    function rewardPeriods() external view returns (uint256) {
        return _rewardBps.length;
    }

    /// @notice What `holder` would receive by claiming now (0 if nothing).
    function claimableReward(address holder) public view returns (uint256) {
        uint256 period = currentPeriod();
        uint16 bps = rewardBpsForPeriod(period);
        if (bps == 0 || lastClaimedPeriod[holder] >= period) return 0;
        return (balanceAtPeriodStart(holder, period) * bps) / 10_000;
    }

    /// @notice Claim the reward for the current period (once per period, on the balance at the period start).
    function claimRewards() external nonReentrant whenNotPaused {
        uint256 period = currentPeriod();
        if (period == 0) revert TooEarly();
        uint16 bps = rewardBpsForPeriod(period);
        if (bps == 0) revert ProgramEnded();

        address holder = _msgSender();
        if (lastClaimedPeriod[holder] >= period) revert AlreadyClaimed();

        uint256 balance = balanceAtPeriodStart(holder, period);
        if (balance == 0) revert NoBalanceAtPeriodStart();

        uint256 reward = (balance * bps) / 10_000;
        lastClaimedPeriod[holder] = period;
        _mint(holder, reward);
        emit RewardClaimed(holder, period, reward);
    }

    // ─────────────────────────────── overrides ───────────────────────────────

    function _mint(address account, uint256 amount) internal override(ERC20, ERC20Capped) {
        ERC20Capped._mint(account, amount);
    }

    function _beforeTokenTransfer(address from, address to, uint256 amount)
        internal
        override(ERC20, ERC20Pausable)
    {
        super._beforeTokenTransfer(from, to, amount);
    }

    function _afterTokenTransfer(address from, address to, uint256 amount) internal override {
        super._afterTokenTransfer(from, to, amount);
        if (from != address(0)) _recordBalance(from);
        if (to != address(0)) _recordBalance(to);
    }

    function _recordBalance(address account) private {
        _balanceHistory[account].push(SafeCast.toUint32(block.timestamp), SafeCast.toUint224(balanceOf(account)));
    }
}
