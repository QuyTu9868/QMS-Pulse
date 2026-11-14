// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {SlowBlockCover} from "../src/SlowBlockCover.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";

/// @dev Giả contract lịch sử EIP-2935: nhận số block (32 byte), trả mã hash đã được test nạp sẵn
contract MockHistory {
    mapping(uint256 => bytes32) public stored; // slot 0

    function set(uint256 n, bytes32 h) external {
        stored[n] = h;
    }

    fallback(bytes calldata data) external returns (bytes memory) {
        bytes32 h = stored[abi.decode(data, (uint256))];
        require(h != bytes32(0), "out of range");
        return abi.encode(h);
    }
}

contract SlowBlockCoverTest is Test {
    address constant HISTORY = 0x0000F90827F1C53a10cb7A02335B175320002935;

    MockUSDC usdc;
    SlowBlockCover cover;
    address user = makeAddr("user");
    address stranger = makeAddr("stranger");
    string pairs; // header QMS thật, xem test/fixtures/pairs.json

    uint256 constant MIN = 100_000; // 0.1 USDC
    uint256 constant MAX = 1_000_000; // 1 USDC
    uint256 constant STAKE = 1_000_000;

    function setUp() public {
        usdc = new MockUSDC();
        cover = new SlowBlockCover(IERC20(address(usdc)), MIN, MAX);
        cover.createMarket(60, 1 hours); // thị trường 0: kẹt hơn 60 giây
        cover.createMarket(40, 1 hours); // thị trường 1: demo, kẹt hơn 40 giây

        usdc.mint(address(this), 10e6);
        usdc.transfer(address(cover), 5e6); // chủ contract nạp sẵn 5 USDC bằng cách chuyển thẳng

        usdc.mint(user, 100e6);
        vm.prank(user);
        usdc.approve(address(cover), type(uint256).max);

        pairs = vm.readFile("test/fixtures/pairs.json");
        vm.etch(HISTORY, address(new MockHistory()).code);
    }

    // ----- tiện ích -----

    /// @dev Contract mới với số tiền nạp sẵn cho trước, dùng cho test về sức chứa và rút tiền
    function _fresh(uint256 pot) internal returns (SlowBlockCover c) {
        c = new SlowBlockCover(IERC20(address(usdc)), MIN, MAX);
        c.createMarket(60, 1 hours);
        if (pot > 0) {
            usdc.mint(address(c), pot);
        }
        vm.prank(user);
        usdc.approve(address(c), type(uint256).max);
        vm.warp(1794349800);
        vm.roll(1000);
    }

    function _hN(string memory k) internal view returns (bytes memory) {
        return vm.parseJsonBytes(pairs, string.concat(".", k, ".hN"));
    }

    function _hN1(string memory k) internal view returns (bytes memory) {
        return vm.parseJsonBytes(pairs, string.concat(".", k, ".hN1"));
    }

    function _n(string memory k) internal view returns (uint256) {
        return vm.parseJsonUint(pairs, string.concat(".", k, ".n"));
    }

    /// @dev Mua gói đúng lúc `atBlock`, giờ `atTime`, rồi nạp mã hash thật của block N+1 vào lịch sử giả
    function _buy(string memory k, uint256 marketId, uint256 stake, uint256 atBlock, uint256 atTime) internal returns (uint256 id) {
        vm.roll(atBlock);
        vm.warp(atTime);
        vm.prank(user);
        id = cover.buyCover(marketId, stake);
        MockHistory(HISTORY).set(_n(k) + 1, vm.parseJsonBytes32(pairs, string.concat(".", k, ".hashN1")));
    }

    function _later() internal {
        vm.roll(330_000); // xa hơn 256 block nên dùng đường EIP-2935
        vm.warp(1794360000);
    }

    // ----- header QMS thật -----

    function test_RealSlowBlock69PaysDouble() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800); // gói có hiệu lực từ block 323903
        uint256 before = usdc.balanceOf(user);
        _later();
        vm.prank(stranger); // ai gọi cũng được, tiền vẫn về người giữ gói
        cover.claim(id, _hN("slow69"), _hN1("slow69"));
        assertEq(usdc.balanceOf(user), before + 2 * STAKE);
        assertTrue(cover.getPolicy(id).claimed);
        assertEq(cover.exposure(), 0);
        assertEq(cover.poolAssets(), 5e6 + STAKE - 2 * STAKE); // quỹ nạp sẵn 5, nhận stake 1, trả 2
    }

    function test_SmallStakePaysDouble() public {
        uint256 id = _buy("slow69", 0, MIN, 323_900, 1794349800);
        uint256 before = usdc.balanceOf(user);
        _later();
        cover.claim(id, _hN("slow69"), _hN1("slow69"));
        assertEq(usdc.balanceOf(user), before + 2 * MIN);
    }

    function test_RealSlowBlock61Pays() public {
        uint256 id = _buy("slow61", 0, STAKE, 323_000, 1794339600);
        _later();
        cover.claim(id, _hN("slow61"), _hN1("slow61")); // 61 > 60
        assertTrue(cover.getPolicy(id).claimed);
    }

    function test_NormalGap14DoesNotPay() public {
        uint256 id = _buy("normal14", 0, STAKE, 326_640, 1794382000);
        _later();
        bytes memory a = _hN("normal14");
        bytes memory b = _hN1("normal14");
        vm.expectRevert(SlowBlockCover.NotSlow.selector);
        cover.claim(id, a, b);
    }

    function test_DemoMarket40sPaysOnRealGap69() public {
        uint256 id = _buy("slow69", 1, STAKE, 323_900, 1794349800);
        _later();
        cover.claim(id, _hN("slow69"), _hN1("slow69"));
        assertTrue(cover.getPolicy(id).claimed);
    }

    function test_ClaimTwiceReverts() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800);
        _later();
        cover.claim(id, _hN("slow69"), _hN1("slow69"));
        bytes memory a = _hN("slow69");
        bytes memory b = _hN1("slow69");
        vm.expectRevert(SlowBlockCover.AlreadyClaimed.selector);
        cover.claim(id, a, b);
    }

    function test_TamperedHeaderReverts() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800);
        _later();
        bytes memory a = _hN("slow69");
        bytes memory b = _hN1("slow69");
        b[b.length - 1] = b[b.length - 1] == 0x00 ? bytes1(0x01) : bytes1(0x00); // sửa 1 byte
        vm.expectRevert(SlowBlockCover.BadHeader.selector);
        cover.claim(id, a, b);
    }

    function test_NotConsecutiveReverts() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800);
        _later();
        bytes memory a = _hN("slow61"); // block khác, không phải cha của N+1
        bytes memory b = _hN1("slow69");
        vm.expectRevert(SlowBlockCover.NotConsecutive.selector);
        cover.claim(id, a, b);
    }

    function test_GapBeforeCoverStartsReverts() public {
        // mua ở block 323911 thì gói có hiệu lực từ block 323914, sau chỗ kẹt ở block 323910
        uint256 id = _buy("slow69", 0, STAKE, 323_911, 1794349800);
        _later();
        bytes memory a = _hN("slow69");
        bytes memory b = _hN1("slow69");
        vm.expectRevert(SlowBlockCover.OutsideWindow.selector);
        cover.claim(id, a, b);
    }

    function test_GapAfterCoverEndsReverts() public {
        // gói hết hạn trước giờ của block N
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794340000);
        _later();
        bytes memory a = _hN("slow69");
        bytes memory b = _hN1("slow69");
        vm.expectRevert(SlowBlockCover.OutsideWindow.selector);
        cover.claim(id, a, b);
    }

    function test_BlockhashPathPaysOut() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800);
        vm.roll(323_920); // cách block 323911 chỉ 9 block
        vm.setBlockhash(323_911, vm.parseJsonBytes32(pairs, ".slow69.hashN1"));
        cover.claim(id, _hN("slow69"), _hN1("slow69"));
        assertTrue(cover.getPolicy(id).claimed);
    }

    function test_PolicyCanBeClaimedAfterItExpired() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800);
        vm.roll(330_000);
        vm.warp(1794349800 + 5 hours);
        cover.claim(id, _hN("slow69"), _hN1("slow69"));
        assertTrue(cover.getPolicy(id).claimed);
    }

    function test_ClaimUnknownPolicyReverts() public {
        bytes memory a = _hN("slow69");
        bytes memory b = _hN1("slow69");
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.claim(99, a, b);
    }

    function test_BlockTooOldForHistoryReverts() public {
        uint256 id = _buy("slow69", 0, STAKE, 323_900, 1794349800);
        MockHistory(HISTORY).set(_n("slow69") + 1, bytes32(0)); // như thể lịch sử đã quên block này
        _later();
        bytes memory a = _hN("slow69");
        bytes memory b = _hN1("slow69");
        vm.expectRevert(SlowBlockCover.BadHeader.selector);
        cover.claim(id, a, b);
    }

    // ----- mua gói -----

    function test_BuyChargesStakeAndSetsStart() public {
        vm.warp(1794349800);
        vm.roll(1000);
        uint256 before = usdc.balanceOf(user);
        vm.prank(user);
        uint256 id = cover.buyCover(0, 0.3e6);
        assertEq(before - usdc.balanceOf(user), 0.3e6);
        SlowBlockCover.Policy memory p = cover.getPolicy(id);
        assertEq(p.holder, user);
        assertEq(p.stake, 0.3e6);
        assertEq(p.startBlock, block.number + cover.WAIT_BLOCKS());
        assertEq(p.end, block.timestamp + 1 hours);
        assertEq(cover.exposure(), 0.6e6); // gấp đôi stake
    }

    function test_StakeBelowMinReverts() public {
        vm.prank(user);
        vm.expectRevert(SlowBlockCover.StakeOutOfRange.selector);
        cover.buyCover(0, MIN - 1);
    }

    function test_StakeAboveMaxReverts() public {
        vm.prank(user);
        vm.expectRevert(SlowBlockCover.StakeOutOfRange.selector);
        cover.buyCover(0, MAX + 1);
    }

    function test_BuyWithoutApproveReverts() public {
        address nobody = makeAddr("nobody");
        usdc.mint(nobody, 10e6);
        vm.prank(nobody);
        vm.expectRevert();
        cover.buyCover(0, STAKE);
    }

    function test_BuyUnknownMarketReverts() public {
        vm.prank(user);
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.buyCover(5, STAKE);
    }

    function test_InactiveMarketCannotBeBought() public {
        cover.setMarketActive(0, false);
        vm.prank(user);
        vm.expectRevert(SlowBlockCover.MarketOff.selector);
        cover.buyCover(0, STAKE);
        cover.setMarketActive(0, true);
        vm.prank(user);
        cover.buyCover(0, STAKE); // mở lại thì mua được
    }

    // ----- sức chứa: tiền nạp sẵn phải đủ trả -----

    function test_OverCapacityReverts() public {
        SlowBlockCover c = _fresh(1.5e6); // mua 1 cần: trả 2 <= 1.5 + 1 = 2.5 nên được
        vm.startPrank(user);
        c.buyCover(0, STAKE);
        assertEq(c.maxBuyable(), 0.5e6); // còn mua thêm được tối đa 0.5
        vm.expectRevert(SlowBlockCover.OverCapacity.selector);
        c.buyCover(0, STAKE); // trả 4 > 1.5 + 2 = 3.5
        vm.stopPrank();
    }

    function test_BuyExactlyToCapacityWorks() public {
        SlowBlockCover c = _fresh(1.5e6);
        vm.startPrank(user);
        c.buyCover(0, STAKE);
        c.buyCover(0, 0.5e6); // trả 3 = 1.5 + 1 + 0.5 = 3, vừa đủ
        vm.expectRevert(SlowBlockCover.OverCapacity.selector);
        c.buyCover(0, MIN); // thêm một chút nữa là vượt
        vm.stopPrank();
        assertEq(c.exposure(), c.poolAssets());
    }

    function test_EmptyPotRejectsBuy() public {
        SlowBlockCover c = _fresh(0);
        assertEq(c.maxBuyable(), 0);
        vm.prank(user);
        vm.expectRevert(SlowBlockCover.OverCapacity.selector);
        c.buyCover(0, MIN);
    }

    // ----- rút tiền (chỉ chủ contract) -----

    function test_OnlyOwnerWithdraws() public {
        vm.prank(user);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, user));
        cover.withdraw(1e6);
    }

    function test_OwnerWithdrawsAllWhenNoCover() public {
        uint256 before = usdc.balanceOf(address(this));
        cover.withdraw(5e6);
        assertEq(usdc.balanceOf(address(this)) - before, 5e6);
        assertEq(cover.poolAssets(), 0);
    }

    function test_WithdrawMoreThanBalanceReverts() public {
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.withdraw(5e6 + 1);
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.withdraw(0);
    }

    function test_WithdrawLockedWhileCoverActive() public {
        SlowBlockCover c = _fresh(2e6);
        vm.prank(user);
        c.buyCover(0, STAKE); // quỹ 3, có thể phải trả 2
        c.withdraw(1e6); // còn 2 = phải trả 2, được
        vm.expectRevert(SlowBlockCover.Locked.selector);
        c.withdraw(1); // rút thêm là thiếu tiền trả
    }

    function test_WithdrawAllowedAfterCoverExpires() public {
        SlowBlockCover c = _fresh(2e6);
        vm.prank(user);
        c.buyCover(0, STAKE);
        vm.warp(block.timestamp + 2 hours); // gói 1 giờ đã hết hạn kể cả khi làm tròn theo giờ
        assertEq(c.exposure(), 0);
        c.withdraw(3e6); // rút hết, kể cả stake của người mua không trúng
        assertEq(c.poolAssets(), 0);
    }

    // ----- thị trường và khởi tạo -----

    function test_OnlyOwnerCreatesMarket() public {
        vm.prank(user);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, user));
        cover.createMarket(60, 1 hours);
    }

    function test_CreateMarketValidation() public {
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.createMarket(0, 1 hours); // ngưỡng 0
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.createMarket(60, 0); // thời lượng 0
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        cover.createMarket(60, 7 hours); // dài hơn 6 giờ
    }

    function test_ConstructorValidation() public {
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        new SlowBlockCover(IERC20(address(0)), MIN, MAX);
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        new SlowBlockCover(IERC20(address(usdc)), 0, MAX);
        vm.expectRevert(SlowBlockCover.BadInput.selector);
        new SlowBlockCover(IERC20(address(usdc)), MAX + 1, MAX);
    }

    // ----- fuzz -----

    /// @dev Bằng chứng ngẫu nhiên không bao giờ làm contract trả tiền
    function testFuzz_RandomHeadersNeverPay(bytes calldata a, bytes calldata b) public {
        vm.prank(user);
        uint256 id = cover.buyCover(0, STAKE);
        vm.roll(block.number + 500);
        uint256 before = usdc.balanceOf(user);
        try cover.claim(id, a, b) {
            revert("claim should not succeed");
        } catch {}
        assertEq(usdc.balanceOf(user), before);
    }

    /// @dev Dù mua theo cách nào, tổng tiền có thể phải trả không bao giờ vượt số dư (luôn đủ trả nếu mọi gói cùng trúng)
    function testFuzz_ExposureNeverExceedsBalance(uint256[8] calldata stakes) public {
        SlowBlockCover c = _fresh(3e6);
        for (uint256 i; i < stakes.length; ++i) {
            vm.prank(user);
            try c.buyCover(0, bound(stakes[i], MIN, MAX)) {} catch {}
            assertLe(c.exposure(), c.poolAssets());
        }
    }
}
