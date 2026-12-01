// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TorrvaQuoteCore} from "./TorrvaQuoteCore.sol";
import {TorrvaTicketMath} from "./TorrvaTicketMath.sol";

/// @title TorrvaTicketLog
/// @notice A public record of quote tickets. stamp() quotes the pool ON CHAIN in the same transaction (the caller cannot type the
///         quote), reads the reference feed's latest round and stores both with the block. Later the same wallet may attach the
///         hash of the swap it actually made and the amount it received, once, within 7 days, so quoted-vs-received is on record.
///         The received amount is the author's statement; the site checks it against that transaction's receipt.
///         Holds no funds (nothing payable, no token transfers), no owner, no admin, no upgrade.
contract TorrvaTicketLog is TorrvaQuoteCore {
    // Reason bits returned by checkStamp / checkAttach and carried by Refused.
    uint256 public constant R_NOT_FACTORY_POOL = 1;
    uint256 public constant R_TOKEN_NOT_IN_POOL = 2;
    uint256 public constant R_ZERO_AMOUNT = 4;
    uint256 public constant R_AMOUNT_TOO_LARGE = 8;
    uint256 public constant R_QUOTE_FAILED = 16;
    uint256 public constant R_PARTIAL_FILL = 32;
    uint256 public constant R_FEED_UNREADABLE = 64;
    uint256 public constant R_BAD_DECIMALS = 128;
    uint256 public constant R_NO_TICKET = 256;
    uint256 public constant R_NOT_AUTHOR = 512;
    uint256 public constant R_ALREADY_ATTACHED = 1024;
    uint256 public constant R_WINDOW_CLOSED = 2048;
    uint256 public constant R_ZERO_TX = 4096;
    uint256 public constant R_ZERO_RECEIVED = 8192;

    /// @notice How long after stamping the author may attach the swap they made.
    uint64 public constant ATTACH_WINDOW = 7 days;

    error Refused(uint256 reasons);

    struct Ticket {
        address author;
        uint64 l2Block;
        uint64 stampedAt;
        address pool;
        address tokenIn;
        address tokenOut;
        address feed;
        uint80 roundId;
        uint64 refUpdatedAt;
        uint256 amountIn;
        uint256 quotedOut;
        int256 refAnswer;
        uint8 refDecimals;
        uint256 effectivePriceE18;
        int256 gapBps;
        bytes32 ticketHash;
        bytes32 swapTx;
        uint256 receivedOut;
        uint64 attachedAt;
    }

    mapping(uint256 => Ticket) private _tickets;
    /// @notice Tickets stamped so far; ids run 1..ticketCount.
    uint256 public ticketCount;
    /// @notice Swaps attached so far.
    uint256 public attachCount;
    /// @notice Tickets stamped per wallet.
    mapping(address => uint256) public ticketsBy;

    event TicketStamped(
        uint256 indexed id,
        address indexed author,
        address indexed tokenOut,
        address pool,
        address tokenIn,
        uint256 amountIn,
        uint256 quotedOut,
        uint256 effectivePriceE18,
        int256 gapBps,
        bytes32 ticketHash
    );
    event TicketReference(uint256 indexed id, address indexed feed, uint80 roundId, int256 answer, uint8 decimals, uint64 updatedAt, uint64 l2Block);
    event SwapAttached(uint256 indexed id, address indexed author, bytes32 swapTx, uint256 receivedOut, int256 receivedVsQuotedBps);

    struct Draft {
        uint256 reasons;
        PoolInfo pool;
        bool zeroForOne;
        Leg leg;
        Reference ref;
    }

    function _draft(address pool, address tokenIn, uint256 amountIn, address feed) internal returns (Draft memory d) {
        if (amountIn == 0) d.reasons |= R_ZERO_AMOUNT;
        if (amountIn > MAX_AMOUNT_IN) d.reasons |= R_AMOUNT_TOO_LARGE;
        if (!isFactoryPool(pool)) {
            d.reasons |= R_NOT_FACTORY_POOL;
            return d;
        }
        d.pool = _poolInfo(pool);
        if (tokenIn == d.pool.token0) d.zeroForOne = true;
        else if (tokenIn != d.pool.token1) d.reasons |= R_TOKEN_NOT_IN_POOL;
        if (d.pool.decimals0 > 18 || d.pool.decimals1 > 18) d.reasons |= R_BAD_DECIMALS;
        if (feed != address(0)) {
            d.ref = _reference(feed);
            if (!d.ref.ok) d.reasons |= R_FEED_UNREADABLE;
        }
        if (d.reasons != 0) return d;
        d.leg = _quoteLeg(d.pool, d.zeroForOne, amountIn);
        if (!d.leg.ok || d.leg.amountOut == 0) d.reasons |= R_QUOTE_FAILED;
        else if (d.leg.amountInUsed < amountIn) d.reasons |= R_PARTIAL_FILL;
    }

    /// @notice Why stamp() with these inputs would be refused right now (0 = it would be stamped). Not a view because quoting runs
    ///         the pool's swap (always undone); call it with eth_call.
    function checkStamp(address pool, address tokenIn, uint256 amountIn, address feed) external returns (uint256) {
        return _draft(pool, tokenIn, amountIn, feed).reasons;
    }

    /// @notice Quotes `amountIn` of `tokenIn` through `pool` now and records the ticket. `feed` is the reference (0 = none);
    ///         `ticketHash` is the hash of the printed ticket the caller saw (any value, stored as given).
    function stamp(address pool, address tokenIn, uint256 amountIn, address feed, bytes32 ticketHash) external returns (uint256 id) {
        Draft memory d = _draft(pool, tokenIn, amountIn, feed);
        if (d.reasons != 0) revert Refused(d.reasons);
        uint256 eff = _effective(d.pool, d.zeroForOne, d.leg);
        uint256 refE18 = d.ref.ok ? TorrvaTicketMath.referenceE18(d.ref.answer, d.ref.decimals) : 0;
        int256 gap = TorrvaTicketMath.gapBps(eff, refE18);
        id = ++ticketCount;
        ticketsBy[msg.sender] += 1;
        Ticket storage t = _tickets[id];
        t.author = msg.sender;
        t.l2Block = _l2Block();
        t.stampedAt = uint64(block.timestamp);
        t.pool = pool;
        t.tokenIn = tokenIn;
        t.tokenOut = d.zeroForOne ? d.pool.token1 : d.pool.token0;
        t.feed = feed;
        t.roundId = d.ref.roundId;
        t.refUpdatedAt = uint64(d.ref.updatedAt);
        t.amountIn = amountIn;
        t.quotedOut = d.leg.amountOut;
        t.refAnswer = d.ref.answer;
        t.refDecimals = d.ref.decimals;
        t.effectivePriceE18 = eff;
        t.gapBps = gap;
        t.ticketHash = ticketHash;
        emit TicketStamped(id, msg.sender, t.tokenOut, pool, tokenIn, amountIn, d.leg.amountOut, eff, gap, ticketHash);
        emit TicketReference(id, feed, d.ref.roundId, d.ref.answer, d.ref.decimals, uint64(d.ref.updatedAt), t.l2Block);
    }

    /// @notice Why attachSwap() would be refused (0 = it would be recorded).
    function checkAttach(uint256 id, address sender, bytes32 swapTx, uint256 receivedOut) public view returns (uint256 reasons) {
        Ticket storage t = _tickets[id];
        if (t.author == address(0)) return R_NO_TICKET;
        if (sender != t.author) reasons |= R_NOT_AUTHOR;
        if (t.attachedAt != 0) reasons |= R_ALREADY_ATTACHED;
        if (block.timestamp >= uint256(t.stampedAt) + ATTACH_WINDOW) reasons |= R_WINDOW_CLOSED;
        if (swapTx == bytes32(0)) reasons |= R_ZERO_TX;
        if (receivedOut == 0) reasons |= R_ZERO_RECEIVED;
    }

    /// @notice The ticket's author records the swap they made after it: its transaction hash and the amount of tokenOut received.
    function attachSwap(uint256 id, bytes32 swapTx, uint256 receivedOut) external {
        uint256 reasons = checkAttach(id, msg.sender, swapTx, receivedOut);
        if (reasons != 0) revert Refused(reasons);
        Ticket storage t = _tickets[id];
        t.swapTx = swapTx;
        t.receivedOut = receivedOut;
        t.attachedAt = uint64(block.timestamp);
        attachCount += 1;
        emit SwapAttached(id, msg.sender, swapTx, receivedOut, TorrvaTicketMath.gapBps(receivedOut, t.quotedOut));
    }

    function getTicket(uint256 id) external view returns (Ticket memory) {
        return _tickets[id];
    }
}
