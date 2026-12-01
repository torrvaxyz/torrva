// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {TorrvaTicketLog} from "../src/TorrvaTicketLog.sol";
import {TorrvaBase} from "./TorrvaTicketLog.t.sol";
import {MockPool, MockToken} from "./TorrvaMocks.sol";

contract TorrvaLogActor is Test {
    TorrvaTicketLog log_;
    MockPool pool;
    address usd;
    address feed;
    address[3] public actors = [address(0xA1), address(0xA2), address(0xA3)];
    uint256 public stamped;
    uint256 public attached;

    constructor(TorrvaTicketLog l, MockPool p, address u, address f) {
        log_ = l;
        pool = p;
        usd = u;
        feed = f;
    }

    function stamp(uint8 who, uint64 amount, bool withFeed) external {
        amount = uint64(bound(amount, 0, 5_000_000e6));
        vm.prank(actors[who % 3]);
        try log_.stamp(address(pool), usd, amount, withFeed ? feed : address(0), bytes32(uint256(amount))) {
            stamped++;
        } catch {}
    }

    function attach(uint8 who, uint256 id, uint96 received) external {
        uint256 n = log_.ticketCount();
        if (n == 0) return;
        id = bound(id, 1, n);
        vm.prank(actors[who % 3]);
        try log_.attachSwap(id, keccak256(abi.encode(id)), received) {
            attached++;
        } catch {}
    }

    function wait(uint32 s) external {
        vm.warp(block.timestamp + bound(s, 0, 3 days));
    }
}

contract TorrvaTicketLogInvariantTest is TorrvaBase {
    TorrvaLogActor actor;

    function setUp() public override {
        super.setUp();
        actor = new TorrvaLogActor(log_, pool, address(usd), address(feed));
        targetContract(address(actor));
    }

    function invariant_countsAgree() public view {
        assertEq(log_.ticketCount(), actor.stamped());
        assertEq(log_.attachCount(), actor.attached());
        assertLe(log_.attachCount(), log_.ticketCount());
        uint256 sum;
        for (uint256 i; i < 3; ++i) sum += log_.ticketsBy(actor.actors(i));
        assertEq(sum, log_.ticketCount());
    }

    function invariant_holdsNothing() public view {
        assertEq(address(log_).balance, 0);
        assertEq(MockToken(address(usd)).balanceOf(address(log_)), 0);
        assertEq(MockToken(address(stock)).balanceOf(address(log_)), 0);
    }

    function invariant_ticketsAreComplete() public view {
        uint256 n = log_.ticketCount();
        for (uint256 id = 1; id <= n && id <= 20; ++id) {
            TorrvaTicketLog.Ticket memory t = log_.getTicket(id);
            assertTrue(t.author != address(0));
            assertGt(t.quotedOut, 0);
            assertGt(t.amountIn, 0);
            if (t.attachedAt != 0) {
                assertTrue(t.swapTx != bytes32(0));
                assertGt(t.receivedOut, 0);
                assertLt(t.attachedAt, t.stampedAt + log_.ATTACH_WINDOW());
            }
        }
    }
}
