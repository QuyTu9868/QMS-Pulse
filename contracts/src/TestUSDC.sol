// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title TestUSDC - token thử nghiệm riêng của QMS Pulse (KHÔNG phải USDC của QWAP, không có giá trị)
/// @notice Ai cũng nhận được FAUCET_AMOUNT token bằng cách gọi faucet(), để thử dApp mà không cần swap.
///         Chủ contract mint thêm được tuỳ ý. Chỉ dùng cho testnet.
contract TestUSDC is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 10e6; // 10 token, 6 số lẻ như USDC thật

    event FaucetUsed(address indexed to, uint256 amount);

    constructor() ERC20("Pulse Test USDC", "pUSDC") Ownable(msg.sender) {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Nhận miễn phí FAUCET_AMOUNT token cho chính ví gọi
    function faucet() external {
        _mint(msg.sender, FAUCET_AMOUNT);
        emit FaucetUsed(msg.sender, FAUCET_AMOUNT);
    }

    /// @notice Chủ contract mint số lượng bất kỳ
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}
