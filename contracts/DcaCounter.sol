// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title DcaCounter
/// @notice The QDay Treasurer's on-chain DCA ledger on the EVM lane.
///         Each call to {recordDca} is one executed DCA tick: the counter is
///         the proof that the agent acted inside its scoped EVM window, and
///         the totals make the action auditable from any explorer.
/// @dev Adapted from the storage-counter pattern of the QoreChain
///      "Build Before Q-Day" workshop-1 Counter (Apache-2.0, QoreChain);
///      the DCA bookkeeping, events and interface here are original to
///      QDay Treasurer.
contract DcaCounter {
    /// @notice How many DCA ticks have been recorded.
    uint256 public ticks;

    /// @notice Cumulative notional across all ticks, in uqor (1 QOR = 1e6 uqor).
    uint256 public totalUqor;

    /// @notice Notional of the most recent tick, in uqor.
    uint256 public lastAmountUqor;

    /// @notice Block number of the most recent tick.
    uint256 public lastTickBlock;

    /// @notice Emitted on every recorded tick.
    event DcaTick(uint256 indexed tick, uint256 amountUqor, uint256 totalUqor);

    /// @notice Record one executed DCA tick of `amountUqor` uqor.
    function recordDca(uint256 amountUqor) external {
        ticks += 1;
        totalUqor += amountUqor;
        lastAmountUqor = amountUqor;
        lastTickBlock = block.number;
        emit DcaTick(ticks, amountUqor, totalUqor);
    }
}
