// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface ITorrvaCallback {
    function uniswapV3SwapCallback(int256 amount0Delta, int256 amount1Delta, bytes calldata data) external;
}

contract MockToken {
    uint8 public decimals;
    mapping(address => uint256) public balanceOf;

    constructor(uint8 d) {
        decimals = d;
    }

    function mint(address to, uint256 a) external {
        balanceOf[to] += a;
    }

    function transfer(address to, uint256 a) external returns (bool) {
        balanceOf[msg.sender] -= a;
        balanceOf[to] += a;
        return true;
    }
}

contract MockFactory {
    mapping(bytes32 => address) public pools;

    function set(address a, address b, uint24 fee, address pool) external {
        pools[keccak256(abi.encode(a, b, fee))] = pool;
        pools[keccak256(abi.encode(b, a, fee))] = pool;
    }

    function getPool(address a, address b, uint24 fee) external view returns (address) {
        return pools[keccak256(abi.encode(a, b, fee))];
    }
}

/// A pool with a fixed price (token1 per token0, raw units, as price1Per0Num / price1Per0Den), a fee in hundredths of a bip,
/// a linear impact of `impactBps` per 1e(decimals) of input, and a depth cap on what it can pay out.
contract MockPool {
    address public token0;
    address public token1;
    uint24 public fee;
    uint160 public sqrtPrice;
    uint128 public liquidity = 1e20;
    uint256 public num;
    uint256 public den;
    uint256 public maxOut;
    // 0 normal, 1 callback garbage (no callback; revert with other data), 2 return normally without callback,
    // 3 pay out first then call back (like the real pool), 4 reenter `target` with `reenterData`
    uint8 public mode;
    address public target;
    bytes public reenterData;
    bool internal entered;

    constructor(address t0, address t1, uint24 f, uint160 sp, uint256 n, uint256 d, uint256 mo) {
        token0 = t0;
        token1 = t1;
        fee = f;
        sqrtPrice = sp;
        num = n;
        den = d;
        maxOut = mo;
    }

    function setMode(uint8 m, address t, bytes calldata data) external {
        mode = m;
        target = t;
        reenterData = data;
    }

    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool) {
        return (sqrtPrice, 0, 0, 0, 0, 0, true);
    }

    function swap(address recipient, bool zeroForOne, int256 amountSpecified, uint160, bytes calldata data) external returns (int256 a0, int256 a1) {
        if (mode == 1) revert("pool says no");
        if (mode == 2) return (0, 0);
        uint256 amountIn = uint256(amountSpecified);
        uint256 net = amountIn - (amountIn * fee) / 1_000_000;
        uint256 out = zeroForOne ? (net * num) / den : (net * den) / num;
        uint256 used = amountIn;
        if (out > maxOut) {
            used = (amountIn * maxOut) / out;
            out = maxOut;
        }
        if (mode == 3) MockToken(zeroForOne ? token1 : token0).mint(recipient, out);
        if (mode == 4 && !entered) {
            entered = true; // the nested swap sees it; the outer revert undoes it
            (bool ok,) = target.call(reenterData);
            ok;
        }
        (a0, a1) = zeroForOne ? (int256(used), -int256(out)) : (-int256(out), int256(used));
        ITorrvaCallback(msg.sender).uniswapV3SwapCallback(a0, a1, data);
        revert("callback returned: the pool would check its balance here");
    }
}

contract MockFeed {
    int256 public answer;
    uint8 public decimals;
    uint256 public updatedAt;
    uint80 public roundId;
    bool public broken;

    constructor(int256 a, uint8 d) {
        answer = a;
        decimals = d;
        updatedAt = block.timestamp;
        roundId = 7;
    }

    function set(int256 a, uint256 u, bool b) external {
        answer = a;
        updatedAt = u;
        broken = b;
        roundId += 1;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!broken, "feed down");
        return (roundId, answer, updatedAt, updatedAt, roundId);
    }
}
