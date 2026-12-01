// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {TorrvaQuoteLens} from "../src/TorrvaQuoteLens.sol";
import {TorrvaTicketLog} from "../src/TorrvaTicketLog.sol";
import {TorrvaQuoteCore} from "../src/TorrvaQuoteCore.sol";
import {TorrvaTicketMath} from "../src/TorrvaTicketMath.sol";
import {MockFactory, MockPool, MockToken, MockFeed} from "./TorrvaMocks.sol";

contract TorrvaMathHarness {
    function eff(uint256 a, uint8 di, uint256 o, uint8 dout) external pure returns (uint256) {
        return TorrvaTicketMath.effectivePriceE18(a, di, o, dout);
    }

    function spot(uint160 s, bool o0, uint8 d0, uint8 d1) external pure returns (uint256) {
        return TorrvaTicketMath.spotPriceE18(s, o0, d0, d1);
    }

    function gap(uint256 p, uint256 r) external pure returns (int256) {
        return TorrvaTicketMath.gapBps(p, r);
    }

    function mulDiv(uint256 a, uint256 b, uint256 d) external pure returns (uint256) {
        return TorrvaTicketMath.mulDiv(a, b, d);
    }

    function ref(int256 a, uint8 d) external pure returns (uint256) {
        return TorrvaTicketMath.referenceE18(a, d);
    }
}

contract TorrvaBase is Test {
    MockFactory factory;
    MockToken usd; // 6 decimals, token0
    MockToken stock; // 18 decimals, token1
    MockPool pool; // the order's example: spot 98 USD per stock, $1,000 buys exactly 10 stock
    MockFeed feed; // reference 100 USD, 8 decimals
    TorrvaQuoteLens lens;
    TorrvaTicketLog log_;
    uint160 constant SQRT_98 = 8003252996398019988390276889636881; // token1 (18 dec) per token0 (6 dec) = 1e18 / 98e6

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        address fAt = 0x1f7d7550B1b028f7571E69A784071F0205FD2EfA;
        vm.etch(fAt, address(new MockFactory()).code);
        factory = MockFactory(fAt);
        usd = new MockToken(6);
        stock = new MockToken(18);
        // 1000e6 in, fee 0 => 10e18 out: num/den = 10e18 / 1000e6 = 1e10.
        pool = new MockPool(address(usd), address(stock), 0, SQRT_98, 1e10, 1, 1_000_000e18);
        factory.set(address(usd), address(stock), 0, address(pool));
        feed = new MockFeed(100e8, 8);
        lens = new TorrvaQuoteLens();
        log_ = new TorrvaTicketLog();
    }

    function one(uint256 a) internal pure returns (uint256[] memory x) {
        x = new uint256[](1);
        x[0] = a;
    }
}

contract TorrvaTicketLogTest is TorrvaBase {
    TorrvaMathHarness m;

    function setUp() public override {
        super.setUp();
        m = new TorrvaMathHarness();
    }

    // ---- the owner's example, as a labelled simulation ------------------------------------------------------------------

    function test_orderExample_gapIsGone() public {
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(1_000e6), address(feed));
        assertEq(q.legs[0].amountOut, 10e18, "10 tokens");
        assertEq(q.effectivePriceE18[0], 100e18, "effective $100");
        assertEq(q.referenceE18, 100e18, "reference $100");
        assertEq(q.gapBps[0], 0, "the 2% gap is gone");
        assertApproxEqAbs(q.spotPriceE18, 98e18, 1e12, "screen $98");
        assertEq(q.spotGapBps, -200);
        assertEq(q.tokenOut, address(stock));
        assertTrue(q.ref.ok);
        assertEq(q.ref.roundId, 7);
    }

    function test_ladderOfSizes() public {
        uint256[] memory a = new uint256[](3);
        a[0] = 100e6;
        a[1] = 1_000e6;
        a[2] = 10_000e6;
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), a, address(feed));
        assertEq(q.legs.length, 3);
        for (uint256 i; i < 3; ++i) assertEq(q.effectivePriceE18[i], 100e18);
    }

    function test_sellDirection() public {
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(stock), one(10e18), address(feed));
        assertEq(q.tokenOut, address(usd));
        assertEq(q.legs[0].amountOut, 1_000e6);
        // price of one whole USD-token in stock units: 0.01 stock
        assertEq(q.effectivePriceE18[0], 1e16);
    }

    function test_noFeed() public {
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(1_000e6), address(0));
        assertFalse(q.ref.ok);
        assertEq(q.referenceE18, 0);
        assertEq(q.gapBps[0], 0);
    }

    // ---- hostile pools ---------------------------------------------------------------------------------------------

    function test_refuses_poolNotFromFactory() public {
        MockPool rogue = new MockPool(address(usd), address(stock), 500, SQRT_98, 1e10, 1, 1e30);
        vm.expectRevert(TorrvaQuoteCore.NotFactoryPool.selector);
        lens.quoteLadder(address(rogue), address(usd), one(1e6), address(feed));
        assertEq(log_.checkStamp(address(rogue), address(usd), 1e6, address(feed)), log_.R_NOT_FACTORY_POOL());
        uint256 nf = log_.R_NOT_FACTORY_POOL();
        vm.expectRevert(abi.encodeWithSelector(TorrvaTicketLog.Refused.selector, nf));
        log_.stamp(address(rogue), address(usd), 1e6, address(feed), 0);
    }

    function test_refuses_eoaAsPool() public {
        assertFalse(lens.isFactoryPool(address(0xBEEF)));
        assertEq(log_.checkStamp(address(0xBEEF), address(usd), 1e6, address(0)), log_.R_NOT_FACTORY_POOL());
    }

    function test_refuses_tokenNotInPool() public {
        vm.expectRevert(TorrvaQuoteCore.TokenNotInPool.selector);
        lens.quoteLadder(address(pool), address(0xCAFE), one(1e6), address(feed));
        assertEq(log_.checkStamp(address(pool), address(0xCAFE), 1e6, address(feed)), log_.R_TOKEN_NOT_IN_POOL());
    }

    function test_refuses_legCount() public {
        vm.expectRevert(TorrvaQuoteCore.TooManyLegs.selector);
        lens.quoteLadder(address(pool), address(usd), new uint256[](0), address(feed));
        vm.expectRevert(TorrvaQuoteCore.TooManyLegs.selector);
        lens.quoteLadder(address(pool), address(usd), new uint256[](9), address(feed));
    }

    function test_poolRevertsWithOtherData_legNotOk() public {
        pool.setMode(1, address(0), "");
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(1e6), address(feed));
        assertFalse(q.legs[0].ok);
        assertEq(q.effectivePriceE18[0], 0);
        assertEq(log_.checkStamp(address(pool), address(usd), 1e6, address(feed)), log_.R_QUOTE_FAILED());
    }

    function test_poolReturnsWithoutCallback_legNotOk() public {
        pool.setMode(2, address(0), "");
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(1e6), address(feed));
        assertFalse(q.legs[0].ok);
    }

    function test_payoutIsUndone() public {
        pool.setMode(3, address(0), "");
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(1_000e6), address(feed));
        assertTrue(q.legs[0].ok);
        assertEq(stock.balanceOf(address(lens)), 0, "the pool's payout was undone");
        log_.stamp(address(pool), address(usd), 1_000e6, address(feed), 0);
        assertEq(stock.balanceOf(address(log_)), 0);
    }

    function test_partialFill() public {
        MockPool thin = new MockPool(address(usd), address(stock), 3000, SQRT_98, 1e10, 1, 5e18);
        factory.set(address(usd), address(stock), 3000, address(thin));
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(thin), address(usd), one(1_000e6), address(feed));
        assertLt(q.legs[0].amountInUsed, 1_000e6);
        assertEq(log_.checkStamp(address(thin), address(usd), 1_000e6, address(feed)), log_.R_PARTIAL_FILL());
    }

    function test_reentrantStampInsideSwapIsRolledBack() public {
        pool.setMode(4, address(log_), abi.encodeCall(TorrvaTicketLog.stamp, (address(pool), address(usd), 1e6, address(0), bytes32("inner"))));
        uint256 id = log_.stamp(address(pool), address(usd), 1_000e6, address(feed), "outer");
        assertEq(id, 1);
        assertEq(log_.ticketCount(), 1);
        assertEq(log_.getTicket(1).ticketHash, bytes32("outer"));
    }

    function test_callbackFromAnyoneReverts() public {
        vm.expectRevert();
        lens.uniswapV3SwapCallback(1, -1, "");
        vm.prank(address(0xA11CE));
        vm.expectRevert();
        log_.uniswapV3SwapCallback(1, -1, "");
    }

    function test_badDecimals() public {
        MockToken weird = new MockToken(24);
        MockPool p = new MockPool(address(usd), address(weird), 500, SQRT_98, 1e10, 1, 1e40);
        factory.set(address(usd), address(weird), 500, address(p));
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(p), address(usd), one(1e6), address(feed));
        assertEq(q.effectivePriceE18[0], 0);
        assertEq(q.spotPriceE18, 0);
        assertEq(log_.checkStamp(address(p), address(usd), 1e6, address(feed)), log_.R_BAD_DECIMALS());
    }

    // ---- feeds ---------------------------------------------------------------------------------------------------------

    function test_feedBroken() public {
        feed.set(100e8, block.timestamp, true);
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(1e6), address(feed));
        assertFalse(q.ref.ok);
        assertEq(log_.checkStamp(address(pool), address(usd), 1e6, address(feed)), log_.R_FEED_UNREADABLE());
        // Without a reference the ticket can still be stamped.
        assertEq(log_.checkStamp(address(pool), address(usd), 1e6, address(0)), 0);
    }

    function test_feedNegativeOrUnset() public {
        feed.set(-1, block.timestamp, false);
        assertFalse(lens.quoteLadder(address(pool), address(usd), one(1e6), address(feed)).ref.ok);
        feed.set(100e8, 0, false);
        assertFalse(lens.quoteLadder(address(pool), address(usd), one(1e6), address(feed)).ref.ok);
        assertEq(log_.checkStamp(address(pool), address(usd), 1e6, address(0xF00D)), log_.R_FEED_UNREADABLE());
    }

    // ---- stamp + attach ---------------------------------------------------------------------------------------------

    function test_stampRecordsChainQuote() public {
        vm.expectEmit(true, true, true, true, address(log_));
        emit TorrvaTicketLog.TicketStamped(1, address(this), address(stock), address(pool), address(usd), 1_000e6, 10e18, 100e18, 0, bytes32("h"));
        uint256 id = log_.stamp(address(pool), address(usd), 1_000e6, address(feed), "h");
        TorrvaTicketLog.Ticket memory t = log_.getTicket(id);
        assertEq(t.author, address(this));
        assertEq(t.quotedOut, 10e18);
        assertEq(t.refAnswer, 100e8);
        assertEq(t.roundId, 7);
        assertEq(t.l2Block, block.number);
        assertEq(log_.ticketsBy(address(this)), 1);
    }

    function test_refuses_zeroAndHugeAmounts() public {
        assertEq(log_.checkStamp(address(pool), address(usd), 0, address(feed)), log_.R_ZERO_AMOUNT());
        assertEq(log_.checkStamp(address(pool), address(usd), (1 << 120) + 1, address(feed)), log_.R_AMOUNT_TOO_LARGE());
    }

    function test_attachFlow() public {
        uint256 id = log_.stamp(address(pool), address(usd), 1_000e6, address(feed), 0);
        uint256 notAuthor = log_.R_NOT_AUTHOR();
        vm.prank(address(0xB0B));
        vm.expectRevert(abi.encodeWithSelector(TorrvaTicketLog.Refused.selector, notAuthor));
        log_.attachSwap(id, "tx", 9e18);
        assertEq(log_.checkAttach(id, address(this), 0, 0), log_.R_ZERO_TX() | log_.R_ZERO_RECEIVED());
        assertEq(log_.checkAttach(99, address(this), "tx", 1), log_.R_NO_TICKET());
        vm.expectEmit(true, true, false, true, address(log_));
        emit TorrvaTicketLog.SwapAttached(id, address(this), "tx", 9.9e18, -100);
        log_.attachSwap(id, "tx", 9.9e18);
        assertEq(log_.attachCount(), 1);
        uint256 twice = log_.R_ALREADY_ATTACHED();
        vm.expectRevert(abi.encodeWithSelector(TorrvaTicketLog.Refused.selector, twice));
        log_.attachSwap(id, "tx2", 9.9e18);
    }

    function test_attachWindowCloses() public {
        uint256 id = log_.stamp(address(pool), address(usd), 1_000e6, address(feed), 0);
        vm.warp(block.timestamp + 7 days);
        assertEq(log_.checkAttach(id, address(this), "tx", 1), log_.R_WINDOW_CLOSED());
    }

    function test_noValueAccepted() public {
        (bool ok,) = address(log_).call{value: 1}(abi.encodeCall(TorrvaTicketLog.stamp, (address(pool), address(usd), 1e6, address(0), bytes32(0))));
        assertFalse(ok);
        (ok,) = address(lens).call{value: 1}("");
        assertFalse(ok);
    }

    // ---- math --------------------------------------------------------------------------------------------------------

    function test_math_spotBothOrientations() public view {
        assertApproxEqAbs(m.spot(SQRT_98, false, 6, 18), 98e18, 1e12);
        // stock as token0 (18) and usd as token1 (6): sqrt(98e6/1e18) * 2^96
        assertApproxEqAbs(m.spot(784318793647005958862247, true, 18, 6), 98e18, 1e12);
        assertEq(m.spot(0, true, 18, 6), 0);
    }

    function test_math_mulDivOverflowReverts() public {
        vm.expectRevert(TorrvaTicketMath.MathOverflow.selector);
        m.mulDiv(type(uint256).max, type(uint256).max, 1);
        vm.expectRevert(TorrvaTicketMath.MathOverflow.selector);
        m.mulDiv(1, 1, 0);
        vm.expectRevert(TorrvaTicketMath.BadDecimals.selector);
        m.eff(1, 19, 1, 18);
        vm.expectRevert(TorrvaTicketMath.BadDecimals.selector);
        m.ref(1, 19);
    }

    function testFuzz_mulDivMatchesNaive(uint128 a, uint128 b, uint128 d) public view {
        vm.assume(d > 0);
        assertEq(m.mulDiv(a, b, d), (uint256(a) * b) / d);
    }

    function testFuzz_mulDivWide(uint256 a, uint256 b) public view {
        vm.assume(a > 0 && b > 0);
        // a * b / b == a whenever b divides cleanly into the 512-bit product.
        assertEq(m.mulDiv(a, b, b), a);
    }

    function testFuzz_effectiveTimesOut(uint64 amountIn, uint96 amountOut) public view {
        vm.assume(amountIn > 0 && amountOut > 0);
        uint256 p = m.eff(amountIn, 6, amountOut, 18);
        // p is USD (1e18) per whole token: p * out / 1e18 / 1e18 * 1e6 is amountIn, rounded down.
        uint256 back = (p * amountOut) / 1e30;
        assertLe(back, amountIn);
        // p > amountIn * 1e30 / out - 1, so back >= amountIn - 1 (out < 2^96 < 1e30).
        assertGe(back + 1, amountIn);
    }

    function testFuzz_gapSign(uint128 p, uint128 r) public view {
        vm.assume(r > 0);
        int256 g = m.gap(p, r);
        if (p > r) assertGe(g, 0);
        if (p < r) assertLe(g, 0);
        if (p == r) assertEq(g, 0);
        assertEq(m.gap(p, 0), 0);
    }

    function testFuzz_stampMatchesLens(uint64 raw) public {
        uint256 amount = bound(raw, 1, 50_000_000e6);
        TorrvaQuoteLens.Ladder memory q = lens.quoteLadder(address(pool), address(usd), one(amount), address(feed));
        uint256 reasons = log_.checkStamp(address(pool), address(usd), amount, address(feed));
        if (reasons != 0) {
            vm.expectRevert(abi.encodeWithSelector(TorrvaTicketLog.Refused.selector, reasons));
            log_.stamp(address(pool), address(usd), amount, address(feed), 0);
            return;
        }
        uint256 id = log_.stamp(address(pool), address(usd), amount, address(feed), 0);
        TorrvaTicketLog.Ticket memory t = log_.getTicket(id);
        assertEq(t.quotedOut, q.legs[0].amountOut);
        assertEq(t.effectivePriceE18, q.effectivePriceE18[0]);
        assertEq(t.gapBps, q.gapBps[0]);
    }
}
