// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title TorrvaTicketMath
/// @notice Pure price arithmetic shared by TorrvaQuoteLens and TorrvaTicketLog, mirrored by the site in src/lib/ticket/math.ts
///         (the site cross-checks every ticket against the lens). Prices are "units of the input token per one whole output
///         token", scaled by 1e18. Every division rounds toward zero.
library TorrvaTicketMath {
    error MathOverflow();
    error BadDecimals();

    uint256 internal constant E18 = 1e18;
    uint256 internal constant Q128 = 1 << 128;

    /// @notice floor(a * b / d) with a 512-bit intermediate. Reverts when d is 0 or the result does not fit 256 bits.
    function mulDiv(uint256 a, uint256 b, uint256 d) internal pure returns (uint256 result) {
        unchecked {
            uint256 prod0;
            uint256 prod1;
            assembly {
                let mm := mulmod(a, b, not(0))
                prod0 := mul(a, b)
                prod1 := sub(sub(mm, prod0), lt(mm, prod0))
            }
            if (d == 0 || d <= prod1) revert MathOverflow();
            if (prod1 == 0) return prod0 / d;
            uint256 remainder;
            assembly {
                remainder := mulmod(a, b, d)
                prod1 := sub(prod1, gt(remainder, prod0))
                prod0 := sub(prod0, remainder)
            }
            uint256 twos = d & (~d + 1);
            assembly {
                d := div(d, twos)
                prod0 := div(prod0, twos)
                twos := add(div(sub(0, twos), twos), 1)
            }
            prod0 |= prod1 * twos;
            uint256 inv = (3 * d) ^ 2;
            inv *= 2 - d * inv;
            inv *= 2 - d * inv;
            inv *= 2 - d * inv;
            inv *= 2 - d * inv;
            inv *= 2 - d * inv;
            inv *= 2 - d * inv;
            result = prod0 * inv;
        }
    }

    /// @notice What one whole output token cost: amountIn / amountOut, both in raw units, as input-token units per whole output
    ///         token scaled by 1e18. 0 when nothing came out.
    function effectivePriceE18(uint256 amountIn, uint8 decIn, uint256 amountOut, uint8 decOut) internal pure returns (uint256) {
        if (decIn > 18 || decOut > 18) revert BadDecimals();
        if (amountOut == 0) return 0;
        return mulDiv(amountIn, 10 ** (uint256(decOut) + 18), amountOut * 10 ** uint256(decIn));
    }

    /// @notice A Chainlink answer with `decimals` decimals, scaled to 1e18. 0 for a non-positive answer.
    function referenceE18(int256 answer, uint8 decimals) internal pure returns (uint256) {
        if (decimals > 18) revert BadDecimals();
        if (answer <= 0) return 0;
        return uint256(answer) * 10 ** (18 - uint256(decimals));
    }

    /// @notice (price - reference) / reference in basis points, signed (positive = paying more than the reference).
    ///         0 when the reference is 0.
    function gapBps(uint256 price, uint256 reference_) internal pure returns (int256) {
        if (reference_ == 0) return 0;
        if (price >= reference_) return int256(mulDiv(price - reference_, 10_000, reference_));
        return -int256(mulDiv(reference_ - price, 10_000, reference_));
    }

    /// @notice The pool's mid price of the output token in input-token units, scaled by 1e18, from slot0's sqrtPriceX96.
    /// @param outIsToken0 true when the output token is the pool's token0.
    function spotPriceE18(uint160 sqrtPriceX96, bool outIsToken0, uint8 dec0, uint8 dec1) internal pure returns (uint256) {
        if (dec0 > 18 || dec1 > 18) revert BadDecimals();
        if (sqrtPriceX96 == 0) return 0;
        // token1 per token0 in raw units, times 2^128.
        uint256 ratioX128 = mulDiv(sqrtPriceX96, sqrtPriceX96, 1 << 64);
        if (ratioX128 == 0) return 0;
        if (outIsToken0) {
            // Price of token0 in token1 = ratio; per whole token0, in whole token1, scaled 1e18.
            return mulDiv(ratioX128, 10 ** (uint256(dec0) + 18), Q128) / 10 ** uint256(dec1);
        }
        return mulDiv(Q128, 10 ** (uint256(dec1) + 18), ratioX128) / 10 ** uint256(dec0);
    }
}
