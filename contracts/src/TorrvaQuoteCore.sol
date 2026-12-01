// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TorrvaTicketMath} from "./TorrvaTicketMath.sol";

interface ITorrvaV3Pool {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function fee() external view returns (uint24);
    function liquidity() external view returns (uint128);
    function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, uint8, bool unlocked);
    function swap(address recipient, bool zeroForOne, int256 amountSpecified, uint160 sqrtPriceLimitX96, bytes calldata data)
        external
        returns (int256 amount0, int256 amount1);
}

interface ITorrvaV3Factory {
    function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address);
}

interface ITorrvaFeed {
    function decimals() external view returns (uint8);
    function latestRoundData() external view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

interface ITorrvaDecimals {
    function decimals() external view returns (uint8);
}

/// @title TorrvaQuoteCore
/// @notice Quoting shared by TorrvaQuoteLens and TorrvaTicketLog. A quote is the pool's own swap run to the point where it asks
///         to be paid: the swap callback always reverts with the amounts, so the pool never receives or sends anything and no
///         state survives. Only pools the Uniswap v3 factory on Robinhood Chain reports for their own (token0, token1, fee) are
///         quoted. Holds no funds, has no owner, cannot be upgraded.
abstract contract TorrvaQuoteCore {
    /// @notice Uniswap v3 factory on Robinhood Chain (chain 4663). Read on chain 30 Nov 2026: getPool(NVDA, USDG, 500) answers
    ///         the NVDA/USDG pool 0xd4eb…14a3.
    address public constant UNISWAP_V3_FACTORY = 0x1f7d7550B1b028f7571E69A784071F0205FD2EfA;

    /// @notice Most sizes quoted in one ladder call.
    uint256 public constant MAX_LEGS = 8;
    /// @notice Largest input amount (raw units) a quote accepts: keeps int256 casts and the price math in range.
    uint256 public constant MAX_AMOUNT_IN = 1 << 120;

    uint160 internal constant MIN_SQRT_RATIO = 4295128739;
    uint160 internal constant MAX_SQRT_RATIO = 1461446703485210103287273052203988822378723970342;
    address internal constant ARBSYS = address(100);
    /// @dev Gas for each probe of an unknown contract (pool getters, decimals, feed reads).
    uint256 internal constant PROBE_GAS = 100_000;

    /// @dev The payload every swap callback reverts with.
    error QuoteResult(uint256 amountInUsed, uint256 amountOut, uint160 sqrtPriceAfter);
    error NotFactoryPool();
    error TokenNotInPool();
    error TooManyLegs();

    struct PoolInfo {
        address pool;
        address token0;
        address token1;
        uint24 fee;
        uint160 sqrtPriceX96;
        int24 tick;
        uint128 liquidity;
        uint8 decimals0;
        uint8 decimals1;
    }

    struct Reference {
        address feed;
        bool ok;
        uint80 roundId;
        int256 answer;
        uint8 decimals;
        uint256 updatedAt;
    }

    struct Leg {
        uint256 amountIn;
        uint256 amountInUsed;
        uint256 amountOut;
        uint256 gasUsed;
        uint160 sqrtPriceAfter;
        bool ok;
    }

    /// @notice True when `pool` is the factory's pool for its own tokens and fee (and has code).
    function isFactoryPool(address pool) public view returns (bool) {
        if (pool.code.length == 0) return false;
        // Each probe gets a fixed gas budget: an unknown contract must not burn the caller's gas (an INVALID opcode or a loop).
        try ITorrvaV3Pool(pool).token0{gas: PROBE_GAS}() returns (address t0) {
            try ITorrvaV3Pool(pool).token1{gas: PROBE_GAS}() returns (address t1) {
                try ITorrvaV3Pool(pool).fee{gas: PROBE_GAS}() returns (uint24 f) {
                    return ITorrvaV3Factory(UNISWAP_V3_FACTORY).getPool{gas: PROBE_GAS}(t0, t1, f) == pool;
                } catch {}
            } catch {}
        } catch {}
        return false;
    }

    function _poolInfo(address pool) internal view returns (PoolInfo memory p) {
        if (!isFactoryPool(pool)) revert NotFactoryPool();
        ITorrvaV3Pool v = ITorrvaV3Pool(pool);
        p.pool = pool;
        p.token0 = v.token0();
        p.token1 = v.token1();
        p.fee = v.fee();
        (p.sqrtPriceX96, p.tick,,,,,) = v.slot0();
        p.liquidity = v.liquidity();
        p.decimals0 = _decimals(p.token0);
        p.decimals1 = _decimals(p.token1);
    }

    /// @dev decimals() of a token; 255 when it does not answer one byte-sized value (the math then refuses it).
    function _decimals(address token) internal view returns (uint8) {
        (bool ok, bytes memory r) = token.staticcall{gas: PROBE_GAS}(abi.encodeCall(ITorrvaDecimals.decimals, ()));
        if (!ok || r.length < 32) return 255;
        uint256 d = abi.decode(r, (uint256));
        return d > 18 ? 255 : uint8(d);
    }

    /// @dev Exact-input quote of one size. Never reverts: a pool that fails to quote yields ok = false.
    function _quoteLeg(PoolInfo memory p, bool zeroForOne, uint256 amountIn) internal returns (Leg memory leg) {
        leg.amountIn = amountIn;
        if (amountIn == 0 || amountIn > MAX_AMOUNT_IN) return leg;
        uint160 limit = zeroForOne ? MIN_SQRT_RATIO + 1 : MAX_SQRT_RATIO - 1;
        uint256 g0 = gasleft();
        try ITorrvaV3Pool(p.pool).swap(address(this), zeroForOne, int256(amountIn), limit, "") {
            // Unreachable for a factory pool: the callback always reverts.
        } catch (bytes memory r) {
            if (r.length == 100 && bytes4(r) == QuoteResult.selector) {
                uint256 inUsed;
                uint256 out;
                uint256 sp;
                assembly {
                    inUsed := mload(add(r, 36))
                    out := mload(add(r, 68))
                    sp := mload(add(r, 100))
                }
                leg.amountInUsed = inUsed;
                leg.amountOut = out;
                leg.sqrtPriceAfter = uint160(sp);
                leg.ok = true;
            }
        }
        leg.gasUsed = g0 - gasleft();
    }

    /// @notice Uniswap v3 swap callback. Never pays: it reverts with the swap's amounts and the price it reached, which ends the
    ///         swap and undoes every transfer the pool made before the call.
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata) external view {
        uint256 inUsed = amount0Delta > 0 ? uint256(amount0Delta) : uint256(amount1Delta > 0 ? amount1Delta : int256(0));
        int256 outSigned = amount0Delta < 0 ? amount0Delta : amount1Delta;
        uint256 out = outSigned < 0 ? uint256(-outSigned) : 0;
        (uint160 sp,,,,,,) = ITorrvaV3Pool(msg.sender).slot0();
        revert QuoteResult(inUsed, out, sp);
    }

    /// @dev Latest round of a Chainlink-style feed; ok = false when it cannot be read or is not positive. feed 0 = no reference.
    function _reference(address feed) internal view returns (Reference memory r) {
        r.feed = feed;
        if (feed == address(0) || feed.code.length == 0) return r;
        try ITorrvaFeed(feed).decimals{gas: PROBE_GAS}() returns (uint8 d) {
            if (d > 18) return r;
            r.decimals = d;
        } catch {
            return r;
        }
        try ITorrvaFeed(feed).latestRoundData{gas: PROBE_GAS}() returns (uint80 id, int256 answer, uint256, uint256 updatedAt, uint80) {
            if (answer <= 0 || updatedAt == 0) return r;
            r.roundId = id;
            r.answer = answer;
            r.updatedAt = updatedAt;
            r.ok = true;
        } catch {}
    }

    /// @dev Robinhood Chain block number (ArbSys); block.number where ArbSys is absent (a plain test chain). The gas is capped:
    ///      a fork of the chain holds the precompile's placeholder code (0xfe), which would otherwise burn all forwarded gas.
    function _l2Block() internal view returns (uint64) {
        (bool ok, bytes memory r) = ARBSYS.staticcall{gas: 30_000}(abi.encodeWithSignature("arbBlockNumber()"));
        if (ok && r.length == 32) return uint64(abi.decode(r, (uint256)));
        return uint64(block.number);
    }

    /// @dev Price of the output token per whole output token in input units (1e18), from a leg.
    function _effective(PoolInfo memory p, bool zeroForOne, Leg memory leg) internal pure returns (uint256) {
        if (!leg.ok || leg.amountOut == 0) return 0;
        (uint8 dIn, uint8 dOut) = zeroForOne ? (p.decimals0, p.decimals1) : (p.decimals1, p.decimals0);
        if (dIn > 18 || dOut > 18) return 0;
        return TorrvaTicketMath.effectivePriceE18(leg.amountInUsed, dIn, leg.amountOut, dOut);
    }
}
