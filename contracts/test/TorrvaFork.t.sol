// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console2} from "forge-std/Test.sol";
import {TorrvaQuoteLens} from "../src/TorrvaQuoteLens.sol";
import {TorrvaTicketLog} from "../src/TorrvaTicketLog.sol";
import {TorrvaQuoteCore} from "../src/TorrvaQuoteCore.sol";

interface IBal {
    function balanceOf(address) external view returns (uint256);
}

/// Real Robinhood Chain state. Runs only with a fork:
///   forge test --match-contract Fork --fork-url http://127.0.0.1:7142 --evm-version cancun
/// (7142 = referensi/qa/rpcproxy.mjs, the official RPC reached through a DNS-over-HTTPS address.)
contract TorrvaForkTest is Test {
    address constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    address constant NVDA = 0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC;
    address constant NVDA_USDG_500 = 0xd4EB21209C4D6093f80B5b84f5C45cc093EA14a3;
    address constant NVDA_FEED = 0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15;
    // A pool on another factory (an Aerodrome-style pool for NVDA/USDG): must be refused.
    address constant OTHER_FACTORY_POOL = 0xA1513DA56f71b83D98124D645828A14a191b8010;

    address constant SNDK_FEED = 0xfb133Fa4B7b385802B693a293606682Df47109A3;
    TorrvaQuoteLens lens;
    TorrvaTicketLog log_;
    bool forked;

    function setUp() public {
        forked = NVDA_USDG_500.code.length > 0;
        if (!forked) return;
        lens = new TorrvaQuoteLens();
        log_ = new TorrvaTicketLog();
    }

    function _sizes() internal pure returns (uint256[] memory a) {
        a = new uint256[](3);
        a[0] = 100e6;
        a[1] = 1_000e6;
        a[2] = 10_000e6;
    }

    function test_fork_ladderNvda() public {
        if (!forked) return;
        uint256 poolUsdg = IBal(USDG).balanceOf(NVDA_USDG_500);
        uint256 g = gasleft();
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(NVDA_USDG_500, USDG, _sizes(), NVDA_FEED);
        console2.log("ladder gas", g - gasleft());
        assertEq(q.tokenOut, NVDA);
        assertTrue(q.ref.ok, "feed");
        assertEq(q.legs.length, 3);
        for (uint256 i; i < 3; ++i) {
            assertTrue(q.legs[i].ok, "leg ok");
            assertGt(q.legs[i].amountOut, 0);
            console2.log("in", q.legs[i].amountIn, "out", q.legs[i].amountOut);
            console2.log("  eff e18", q.effectivePriceE18[i]);
            console2.logInt(q.gapBps[i]);
            console2.log("  gas", q.legs[i].gasUsed);
        }
        // Bigger orders never get a better price.
        assertGe(q.effectivePriceE18[1], q.effectivePriceE18[0]);
        assertGe(q.effectivePriceE18[2], q.effectivePriceE18[1]);
        // Spot is below every effective price (fee + impact).
        assertLe(q.spotPriceE18, q.effectivePriceE18[0]);
        console2.log("spot e18", q.spotPriceE18, "ref e18", q.referenceE18);
        // Nothing moved: the pool holds the same USDG.
        assertEq(IBal(USDG).balanceOf(NVDA_USDG_500), poolUsdg);
        assertEq(IBal(USDG).balanceOf(address(lens)), 0);
    }

    function test_fork_sellLadder() public {
        if (!forked) return;
        uint256[] memory a = new uint256[](1);
        a[0] = 1e18;
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(NVDA_USDG_500, NVDA, a, NVDA_FEED);
        assertEq(q.tokenOut, USDG);
        assertTrue(q.legs[0].ok);
    }

    function test_fork_refusesOtherFactoryPool() public {
        if (!forked) return;
        if (OTHER_FACTORY_POOL.code.length == 0) return;
        vm.expectRevert(TorrvaQuoteCore.NotFactoryPool.selector);
        lens.quoteLadder(OTHER_FACTORY_POOL, USDG, _sizes(), NVDA_FEED);
    }

    function test_fork_stampAndAttach() public {
        if (!forked) return;
        assertEq(log_.checkStamp(NVDA_USDG_500, USDG, 1_000e6, NVDA_FEED), 0);
        uint256 g = gasleft();
        uint256 id = log_.stamp(NVDA_USDG_500, USDG, 1_000e6, NVDA_FEED, keccak256("ticket"));
        console2.log("stamp gas", g - gasleft());
        TorrvaTicketLog.Ticket memory t = log_.getTicket(id);
        assertEq(t.tokenOut, NVDA);
        assertGt(t.quotedOut, 0);
        assertGt(t.roundId, 0);
        log_.attachSwap(id, keccak256("tx"), t.quotedOut - 1);
        assertEq(log_.attachCount(), 1);
    }

    function test_fork_thinPool_priceRunsAway() public {
        if (!forked) return;
        // SNDK/USDG 1% pool: a few thousand USDG deep on 30 Nov. A 200k USDG order either cannot fill or pays far above the reference.
        address pool = 0xA1e1C9519cD5ae47e9A935645E1A7b935b944559;
        uint256 r = log_.checkStamp(pool, USDG, 200_000e6, SNDK_FEED);
        if (r != 0) {
            assertTrue(r & (log_.R_PARTIAL_FILL() | log_.R_QUOTE_FAILED()) != 0, "refused for depth");
            return;
        }
        uint256[] memory a = new uint256[](1);
        a[0] = 200_000e6;
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(pool, USDG, a, SNDK_FEED);
        console2.logInt(q.gapBps[0]);
        assertGt(q.gapBps[0], 1_000, "a thin pool charges far above the reference at this size");
    }
}
