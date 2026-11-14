// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title SlowBlockCover - bảo hiểm khi chain bị kẹt (hai block liền nhau cách nhau quá lâu)
/// @notice Người mua chọn số tiền mua (stake) trong khoảng [minStake, maxStake]. Nếu trong thời gian của gói có
///         hai block liền nhau cách nhau hơn `thresholdSec` giây thì người giữ gói nhận GẤP ĐÔI stake.
///         Bằng chứng là header của hai block, được kiểm bằng mã hash block có sẵn trên chain.
/// @dev Tiền trả thêm đến từ số tiền chủ contract nạp sẵn (chuyển USDC thẳng tới địa chỉ contract) và từ stake
///      của những người mua không trúng. Chủ contract rút được phần không bị giữ cho các gói đang chạy.
///      Giới hạn an toàn:
///      - Tổng tiền có thể phải trả trên các gói đang chạy không vượt quá số dư của contract.
///      - Gói chỉ bắt đầu bảo vệ sau WAIT_BLOCKS block kể từ lúc mua.
///      Lưu ý tin cậy: giờ của block do người tạo block đặt (chênh được khoảng 15 giây),
///      nên ngưỡng phải cao hơn nhiều so với mức chênh đó.
contract SlowBlockCover is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Contract lịch sử block theo EIP-2935, cho tra mã hash khoảng 8191 block gần nhất
    address public constant HISTORY = 0x0000F90827F1C53a10cb7A02335B175320002935;
    uint256 public constant WAIT_BLOCKS = 3; // gói bắt đầu bảo vệ sau từng này block
    uint256 public constant MAX_DURATION = 6 hours;
    uint256 public constant PAYOUT_MULTIPLE = 2; // trả gấp đôi stake
    uint256 private constant BUCKET = 1 hours; // gom tiền có thể phải trả theo giờ hết hạn
    uint256 private constant BUCKET_SPAN = 8; // số giờ phải cộng khi tính tổng (đủ cho MAX_DURATION)

    IERC20 public immutable token; // USDC test
    uint256 public immutable minStake; // số tiền mua tối thiểu
    uint256 public immutable maxStake; // số tiền mua tối đa

    struct Market {
        uint64 thresholdSec; // kẹt nếu hai block cách nhau HƠN từng này giây
        uint64 durationSec; // gói bảo vệ bao lâu
        bool active; // còn bán không
    }

    struct Policy {
        address holder; // người nhận tiền
        uint32 marketId;
        uint64 startBlock; // chỉ tính kẹt từ block này trở đi
        uint64 end; // hết hạn (unix time)
        bool claimed; // đã nhận tiền chưa
        uint128 stake; // số tiền đã mua; tiền trả = stake x PAYOUT_MULTIPLE
    }

    Market[] private markets;
    Policy[] private policies;

    // Tiền có thể phải trả, gom theo giờ hết hạn
    mapping(uint256 => uint256) private exposureAt;

    event MarketCreated(uint256 indexed id, uint64 thresholdSec, uint64 durationSec);
    event MarketActive(uint256 indexed id, bool active);
    event Withdrawn(address indexed to, uint256 amount);
    event CoverBought(uint256 indexed id, address indexed holder, uint256 indexed marketId, uint256 stake, uint64 startBlock, uint64 end);
    event Claimed(uint256 indexed id, address indexed holder, uint256 blockN, uint256 gapSec, uint256 payout);

    error BadInput();
    error MarketOff();
    error StakeOutOfRange();
    error OverCapacity(); // contract chưa đủ tiền để trả nếu mọi gói đang chạy cùng trúng
    error Locked(); // rút sẽ làm contract không đủ tiền trả các gói đang chạy
    error AlreadyClaimed();
    error BadHeader(); // header không khớp mã hash block thật, hoặc sai định dạng
    error NotConsecutive(); // hai header không phải hai block liền nhau
    error OutsideWindow(); // chỗ kẹt nằm ngoài thời gian gói bảo vệ
    error NotSlow(); // khoảng cách không vượt ngưỡng

    constructor(IERC20 rewardToken, uint256 minStake_, uint256 maxStake_) Ownable(msg.sender) {
        if (address(rewardToken) == address(0) || minStake_ == 0 || minStake_ > maxStake_ || maxStake_ > type(uint128).max) {
            revert BadInput();
        }
        token = rewardToken;
        minStake = minStake_;
        maxStake = maxStake_;
    }

    // ---------------------------------------------------------------- thị trường và tiền (chỉ chủ contract)

    function createMarket(uint64 thresholdSec, uint64 durationSec) external onlyOwner returns (uint256 id) {
        if (thresholdSec == 0 || durationSec == 0 || durationSec > MAX_DURATION) revert BadInput();
        id = markets.length;
        markets.push(Market(thresholdSec, durationSec, true));
        emit MarketCreated(id, thresholdSec, durationSec);
    }

    function setMarketActive(uint256 id, bool active) external onlyOwner {
        if (id >= markets.length) revert BadInput();
        markets[id].active = active;
        emit MarketActive(id, active);
    }

    /// @notice Chủ contract rút tiền. Chỉ rút được phần dư sau khi giữ lại đủ để trả các gói đang chạy.
    /// @dev Nạp tiền: chuyển USDC thẳng tới địa chỉ contract, không cần hàm riêng.
    function withdraw(uint256 amount) external onlyOwner nonReentrant {
        uint256 assets = poolAssets();
        if (amount == 0 || amount > assets) revert BadInput();
        if (assets - amount < exposure()) revert Locked();
        token.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    // ---------------------------------------------------------------- mua gói

    /// @notice Mua gói với số tiền `stake`. Điều kiện trước: đã approve đúng `stake` token cho contract.
    function buyCover(uint256 marketId, uint256 stake) external nonReentrant returns (uint256 id) {
        if (marketId >= markets.length) revert BadInput();
        Market storage m = markets[marketId];
        if (!m.active) revert MarketOff();
        if (stake < minStake || stake > maxStake) revert StakeOutOfRange();

        token.safeTransferFrom(msg.sender, address(this), stake);

        uint256 end = block.timestamp + m.durationSec;
        exposureAt[end / BUCKET] += stake * PAYOUT_MULTIPLE;
        if (exposure() > poolAssets()) revert OverCapacity();

        id = policies.length;
        uint64 startBlock = uint64(block.number + WAIT_BLOCKS);
        policies.push(Policy(msg.sender, uint32(marketId), startBlock, uint64(end), false, uint128(stake)));
        emit CoverBought(id, msg.sender, marketId, stake, startBlock, uint64(end));
    }

    // ---------------------------------------------------------------- đòi tiền

    /// @notice Đòi tiền bằng header (RLP) của hai block liền nhau N và N+1. Ai gọi cũng được,
    ///         tiền luôn trả cho người giữ gói. Phải gọi trong khoảng 8191 block (~26 giờ) sau block N+1.
    function claim(uint256 id, bytes calldata headerN, bytes calldata headerN1) external nonReentrant {
        if (id >= policies.length) revert BadInput();
        Policy storage p = policies[id];
        if (p.claimed) revert AlreadyClaimed();
        Market storage m = markets[p.marketId];

        (bytes32 parent1, uint256 num1, uint256 ts1) = _parse(headerN1);
        (, uint256 num0, uint256 ts0) = _parse(headerN);

        // Hai header phải là hai block liền nhau và header N+1 phải là block thật
        if (num1 != num0 + 1 || keccak256(headerN) != parent1) revert NotConsecutive();
        if (keccak256(headerN1) != _canonicalHash(num1)) revert BadHeader();

        // Chỗ kẹt phải bắt đầu sau khi gói có hiệu lực và trước khi gói hết hạn
        if (num0 < p.startBlock || ts0 >= p.end) revert OutsideWindow();
        if (ts1 <= ts0 || ts1 - ts0 <= m.thresholdSec) revert NotSlow();

        p.claimed = true;
        uint256 payout = uint256(p.stake) * PAYOUT_MULTIPLE;
        exposureAt[uint256(p.end) / BUCKET] -= payout;
        token.safeTransfer(p.holder, payout);
        emit Claimed(id, p.holder, num0, ts1 - ts0, payout);
    }

    // ---------------------------------------------------------------- hàm đọc

    /// @notice Số USDC contract đang giữ (tiền nạp sẵn cộng stake của các gói)
    function poolAssets() public view returns (uint256) {
        return token.balanceOf(address(this));
    }

    /// @notice Tổng tiền có thể phải trả trên các gói chưa hết hạn. Tính tròn theo giờ nên có thể
    ///         cao hơn thực tế tối đa khoảng một giờ (nghiêng về phía an toàn).
    function exposure() public view returns (uint256 total) {
        uint256 first = block.timestamp / BUCKET;
        for (uint256 i; i < BUCKET_SPAN; ++i) {
            total += exposureAt[first + i];
        }
    }

    /// @notice Stake lớn nhất còn mua được lúc này (đã giới hạn bởi maxStake). Dưới minStake nghĩa là hết chỗ.
    /// @dev Mua stake s cần: exposure + 2s <= balance + s, tức s <= balance - exposure.
    function maxBuyable() external view returns (uint256) {
        uint256 assets = poolAssets();
        uint256 used = exposure();
        uint256 free = assets > used ? assets - used : 0;
        return free < maxStake ? free : maxStake;
    }

    function marketCount() external view returns (uint256) {
        return markets.length;
    }

    function getMarket(uint256 id) external view returns (Market memory) {
        return markets[id];
    }

    function policyCount() external view returns (uint256) {
        return policies.length;
    }

    function getPolicy(uint256 id) external view returns (Policy memory) {
        return policies[id];
    }

    // ---------------------------------------------------------------- kiểm block

    /// @dev Mã hash thật của block n: dùng BLOCKHASH nếu còn trong 256 block, không thì hỏi contract EIP-2935
    function _canonicalHash(uint256 n) private view returns (bytes32) {
        if (n >= block.number) revert BadHeader();
        if (block.number - n <= 256) return blockhash(n);
        (bool ok, bytes memory ret) = HISTORY.staticcall(abi.encode(n));
        if (!ok || ret.length != 32) revert BadHeader(); // quá cũ hoặc chain không có EIP-2935
        return abi.decode(ret, (bytes32));
    }

    /// @dev Đọc parentHash (trường 0), number (trường 8) và timestamp (trường 11) của một header RLP.
    ///      Header đã được ràng buộc bằng mã hash nên chỉ cần đọc đúng vị trí, không cần kiểm hết cấu trúc.
    function _parse(bytes calldata h) private pure returns (bytes32 parent, uint256 number, uint256 ts) {
        if (h.length == 0) revert BadHeader();
        uint8 b0 = uint8(h[0]);
        uint256 p = 0;
        if (b0 >= 0xf8) {
            p = 1 + (b0 - 0xf7); // danh sách dài: byte đầu + các byte độ dài
        } else if (b0 >= 0xc0) {
            p = 1; // danh sách ngắn
        } else {
            revert BadHeader();
        }
        for (uint256 i; i <= 11; ++i) {
            (uint256 s, uint256 l) = _item(h, p);
            if (s + l > h.length) revert BadHeader();
            if (i == 0) {
                if (l != 32) revert BadHeader();
                parent = bytes32(h[s:s + 32]);
            } else if (i == 8) {
                number = _toUint(h[s:s + l]);
            } else if (i == 11) {
                ts = _toUint(h[s:s + l]);
            }
            p = s + l;
        }
    }

    /// @dev Đọc một chuỗi byte RLP bắt đầu tại p, trả về vị trí bắt đầu dữ liệu và độ dài
    function _item(bytes calldata h, uint256 p) private pure returns (uint256 start, uint256 len) {
        if (p >= h.length) revert BadHeader();
        uint8 b = uint8(h[p]);
        if (b < 0x80) return (p, 1); // một byte đơn
        if (b <= 0xb7) return (p + 1, b - 0x80); // chuỗi ngắn
        if (b <= 0xbf) {
            uint256 ll = b - 0xb7; // chuỗi dài: ll byte chứa độ dài
            if (ll > 8 || p + 1 + ll > h.length) revert BadHeader();
            for (uint256 i; i < ll; ++i) {
                len = (len << 8) | uint8(h[p + 1 + i]);
            }
            return (p + 1 + ll, len);
        }
        revert BadHeader(); // trường header không phải danh sách
    }

    function _toUint(bytes calldata b) private pure returns (uint256 v) {
        if (b.length > 32) revert BadHeader();
        for (uint256 i; i < b.length; ++i) {
            v = (v << 8) | uint8(b[i]);
        }
    }
}
