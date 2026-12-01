// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TorrvaQuoteCore} from "./TorrvaQuoteCore.sol";
import {TorrvaTicketMath} from "./TorrvaTicketMath.sol";

/// @title TorrvaQuoteLens
/// @notice One eth_call answers a whole quote ticket: the Chainlink round used as the reference (answer, round id, updatedAt),
///         the pool's state, and for up to eight input sizes the exact-input amount out, the price paid per whole token, the gap
///         to the reference in basis points and the swap's measured execution gas. Meant to be called with eth_call; a
///         transaction that calls it changes nothing. Stateless: no storage, no owner, no funds, no upgrade.
/// @dev The reference is read in USD (Chainlink) while prices are in input-token units: the site treats 1 USDG as 1 USD and
///      shows the USDG / USD feed next to every ticket.
contract TorrvaQuoteLens is TorrvaQuoteCore {
    struct Ladder {
        PoolInfo pool;
        Reference ref;
        address tokenIn;
        address tokenOut;
        uint256 referenceE18;
        uint256 spotPriceE18;
        int256 spotGapBps;
        Leg[] legs;
        uint256[] effectivePriceE18;
        int256[] gapBps;
        uint64 l2Block;
        uint64 timestamp;
    }

    /// @notice Quotes `amountsIn` of `tokenIn` through `pool` and reads `feed` (address 0 = no reference).
    function quoteLadder(address pool, address tokenIn, uint256[] calldata amountsIn, address feed) external returns (Ladder memory q) {
        uint256 n = amountsIn.length;
        if (n == 0 || n > MAX_LEGS) revert TooManyLegs();
        q.pool = _poolInfo(pool);
        bool zeroForOne;
        if (tokenIn == q.pool.token0) zeroForOne = true;
        else if (tokenIn != q.pool.token1) revert TokenNotInPool();
        q.tokenIn = tokenIn;
        q.tokenOut = zeroForOne ? q.pool.token1 : q.pool.token0;
        q.ref = _reference(feed);
        q.l2Block = _l2Block();
        q.timestamp = uint64(block.timestamp);
        bool decOk = q.pool.decimals0 <= 18 && q.pool.decimals1 <= 18;
        if (q.ref.ok) q.referenceE18 = TorrvaTicketMath.referenceE18(q.ref.answer, q.ref.decimals);
        if (decOk) {
            // Output token priced in input units: the output is token1 when selling token0 (zeroForOne).
            q.spotPriceE18 = TorrvaTicketMath.spotPriceE18(q.pool.sqrtPriceX96, !zeroForOne, q.pool.decimals0, q.pool.decimals1);
            q.spotGapBps = TorrvaTicketMath.gapBps(q.spotPriceE18, q.referenceE18);
        }
        q.legs = new Leg[](n);
        q.effectivePriceE18 = new uint256[](n);
        q.gapBps = new int256[](n);
        for (uint256 i; i < n; ++i) {
            Leg memory leg = _quoteLeg(q.pool, zeroForOne, amountsIn[i]);
            q.legs[i] = leg;
            uint256 eff = _effective(q.pool, zeroForOne, leg);
            q.effectivePriceE18[i] = eff;
            q.gapBps[i] = eff == 0 ? int256(0) : TorrvaTicketMath.gapBps(eff, q.referenceE18);
        }
    }
}
