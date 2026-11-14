// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {TestUSDC} from "../src/TestUSDC.sol";

contract TestUSDCTest is Test {
    TestUSDC token;
    address user = makeAddr("user");

    function setUp() public {
        token = new TestUSDC();
    }

    function test_FaucetGivesTenToCaller() public {
        vm.prank(user);
        token.faucet();
        assertEq(token.balanceOf(user), 10e6);
        assertEq(token.totalSupply(), 10e6);
    }

    function test_FaucetCanBeUsedAgain() public {
        vm.startPrank(user);
        token.faucet();
        token.faucet();
        vm.stopPrank();
        assertEq(token.balanceOf(user), 20e6);
    }

    function test_SixDecimalsAndName() public view {
        assertEq(token.decimals(), 6);
        assertEq(token.symbol(), "pUSDC");
    }

    function test_OwnerMints() public {
        token.mint(user, 123e6);
        assertEq(token.balanceOf(user), 123e6);
    }

    function test_OnlyOwnerMints() public {
        vm.prank(user);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, user));
        token.mint(user, 1e6);
    }
}
