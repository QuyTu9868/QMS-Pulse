# Checkpoints - QMS Pulse

Bảng theo dõi tốc độ chain QMS + bảo hiểm khi block bị kẹt.
Hạn nộp Builder Program: 18/11/2026. Mục tiêu nộp: 17/11. Dự phòng: 18/11.
dApp cũ (chợ bài toán tối ưu) đã cất ở `_archive/optimization-market/`.

## Thông số đã chốt (từ nghiên cứu 11/11)

- Ngưỡng kẹt: khoảng cách 2 block liền nhau > 60 giây (khả năng ~9.4%/giờ, đo trên 20.000 block).
- LUẬT MỚI (12/11, theo yêu cầu): người mua tự chọn số tiền từ 0.1 đến 1 USDC cho mỗi gói. Nếu chain kẹt trong thời gian của gói thì nhận GẤP ĐÔI số đã mua. Mỗi gói trả tối đa 1 lần.
- Thị trường (chủ contract tạo, không còn phí và tiền trả cố định): kẹt > 60s gói 1 giờ, kẹt > 60s gói 6 giờ, và thị trường demo kẹt > 40s gói 1 giờ.
- Không còn quỹ nạp theo cổ phần và không còn trang quỹ. Chủ contract nạp tiền bằng cách chuyển USDC thẳng tới địa chỉ contract, và rút bằng `withdraw` (chỉ rút được phần dư sau khi giữ đủ tiền trả các gói đang chạy).
- Mua gói chỉ được khi tổng tiền có thể phải trả <= số dư contract (mua stake s cần s <= số dư - tiền có thể phải trả). Gói bắt đầu sau 3 block.
- Bằng chứng: header của block N và N+1; kiểm hash qua BLOCKHASH hoặc contract lịch sử EIP-2935 `0x0000F90827F1C53a10cb7A02335B175320002935` (~8191 block, ~26 giờ).
- Thị trường demo: ngưỡng 40 giây (~76%/giờ) để chắc có cảnh trả tiền khi quay video. Lưu ý: trả gấp đôi thì gói 60s (~9%/giờ) bất lợi cho người mua, gói 40s lại có lợi; phải nói rõ khi trình bày.
- Tiền: USDC test `0xDd4D61DF875cc613E1372c78827a5F4C2741bf11` (6 số lẻ). Gas: QMS.
- Test được bằng 1 ví: nạp quỹ, mua gói, nộp bằng chứng, nhận tiền.

## Các bước

| # | Ngày | Việc | Xong khi |
|---|------|------|----------|
| 1 ✅ | 11/11 | Dựng khung project (Hardhat + Foundry + Next.js), lấy mẫu header QMS thật làm dữ liệu test | Compile được, có file header mẫu đã khớp hash |
| 2 ✅ | 11/11 | Contract: quỹ (nạp/rút có khoá), mua gói (approve trước), đòi tiền bằng 2 header, các giới hạn an toàn | Compile sạch, đúng thông số trên |
| 3 ✅ | 11/11 | Test Foundry (header thật, gian lận header, đòi 2 lần, hết hạn, vượt sức chứa) + Slither | Test pass, Slither không còn lỗi nặng |
| 4 ✅ | 11/11 | Dữ liệu bảng theo dõi: đọc thời gian block qua RPC, tính block kẹt, biểu đồ, xác suất | Số liệu khớp với script nghiên cứu |
| 5 ✅ | 11/11 | Frontend: trang giới thiệu + bảng theo dõi, mua gói, đòi tiền (tự tìm block kẹt), trang người nạp quỹ. Dùng skill Impeccable | Chạy trọn luồng 1 ví trên chain giả lập |
| 6 ✅ (đã deploy, chờ nạp USDC) | 12/11 | Deploy lên QMS testnet (CHỜ BẠN DUYỆT), script deploy lại khi chain reset | Contract có trên explorer, luồng thật chạy được |
| 7 | 16/11 | Review giao diện bằng Impeccable, README, video demo 2 phút | Link demo chạy thật, video xong |
| 8 | 17/11 | Nộp đơn qms.finance/builders-program | Đã nộp |

## Rủi ro cần nói rõ khi nộp

- Đội QMS đang chạy toàn bộ máy đào: có thể cố tình làm kẹt block, và lệch giờ block ~15 giây. Giữ ngưỡng >= 60 giây, đề xuất QMS làm người nạp quỹ.
- Chain reset đầu tháng 12: cần script deploy lại.

## Ghi chú bước 1 (xong 11/11)

- Khung `contracts/`: Hardhat 2 (deploy) + Foundry (test) + OpenZeppelin, chung thư mục `src`. Cấu hình lấy từ dApp cũ.
- Dữ liệu test thật: `contracts/test/fixtures/headers.json`, 6 header thô của QMS testnet, cả 6 đều khớp mã hash trên RPC.
  - Kẹt thật 69 giây: block 323910 -> 323911.
  - Kẹt thật 61 giây: block 323044 -> 323045.
  - Bình thường 14 giây: block 326654 -> 326655.
- Header QMS là kiểu Ethereum chuẩn sau Prague, 21 trường, `timestamp` là trường thứ 12 (chỉ số 11), `parentHash` là trường đầu.
- Còn nhớ: giới hạn bằng chứng ~8191 block (~26 giờ) nhờ contract EIP-2935. Các block trên sẽ cũ dần, dùng làm dữ liệu test cố định thì không sao.

## Ghi chú bước 2 (xong 11/11)

- Contract: `contracts/src/SlowBlockCover.sol`. Compile sạch bằng Hardhat và Foundry. CHƯA deploy.
- Hàm chính: `deposit`/`withdraw` (quỹ theo cổ phần), `buyCover(marketId)` (cần approve phí trước), `claim(id, headerN, headerN1)` (ai gọi cũng được, tiền về người giữ gói), `createMarket`/`setMarketActive` (chỉ chủ contract).
- Hàm đọc cho frontend: `poolAssets`, `capacity`, `exposure`, `walletExposure`, `marketCount/getMarket`, `policyCount/getPolicy`.
- Tham số khi deploy: token USDC và `walletCapBps` (mức tối đa mỗi ví, phần vạn của sức chứa; 500 = 5%). Test dùng 10000.
- Kiểm bằng chứng: header N+1 phải khớp mã hash thật (BLOCKHASH nếu trong 256 block, không thì contract EIP-2935), header N phải là cha của N+1. Chỗ kẹt phải bắt đầu từ block `startBlock` (mua + 3 block) và trước khi gói hết hạn.
- ĐÃ BỎ so với kế hoạch: "không bán khi block mới nhất trễ > 30 giây". Contract không đọc được giờ của block trước nếu không có header, nên không kiểm được on-chain. Dữ liệu cho thấy block chậm không đi thành chùm nên rủi ro thấp; vẫn còn thời gian chờ 3 block.
- Test sơ bộ (bước 3 sẽ mở rộng): 10 test dùng header QMS thật, đều pass: kẹt 69s và 61s trả tiền, 14s không trả, thị trường demo 40s, đòi 2 lần, sửa 1 byte header, hai block không liền nhau, chỗ kẹt trước lúc có hiệu lực, sau lúc hết hạn, đường BLOCKHASH.

## Ghi chú bước 3 (xong 11/11)

- Test Foundry: 33/33 pass (14 test header thật + 19 test quỹ, giới hạn, quyền, 2 test fuzz 256 lần). Độ phủ `SlowBlockCover.sol`: 95% dòng.
- Gas trung bình: đòi tiền ~38k, mua gói ~167k, nạp quỹ ~102k, rút quỹ ~75k.
- Slither: còn 3 cảnh báo nhẹ, đều có chủ đích: (1) so sánh `== 0` để chặn nạp 0 và mint 0 cổ phần, (2) `staticcall` tới contract EIP-2935. Không có lỗi nặng.
- Chưa test trên chain thật hay có EIP-2935 thật: đường EIP-2935 mới chỉ test với contract giả (mã hash lấy từ header QMS thật). Bước deploy sẽ kiểm bằng một lần đòi tiền thật trên testnet.
- File `.env` ở thư mục gốc là ví của chủ dự án. Chỉ dùng khi deploy (bước 6) và phải được duyệt trước. Hardhat đọc `.env` ở thư mục `contracts/`, lúc đó cần trỏ đúng.

## Ghi chú bước 4 (xong 11/11)

- Khung `web/` đã dựng (Next.js 15, wagmi, viem, RainbowKit). Chưa có giao diện; phong cách sẽ chọn ở bước 5 bằng Impeccable (cần viết PRODUCT.md mới cho QMS Pulse).
- `web/lib/pulse.ts`: đọc giờ block qua RPC (gọi thẳng từ trình duyệt, CORS mở), lưu tạm trong localStorage và tự bỏ khi chain reset; tính khoảng cách giữa các block, thống kê, số lần kẹt, xác suất kẹt theo cửa sổ, biểu đồ theo giờ, histogram, và `claimableEvents` (đúng điều kiện contract).
- `web/lib/header.ts`: dựng header thô từ dữ liệu RPC và tự kiểm mã hash trước khi dùng làm bằng chứng đòi tiền.
- Kiểm chứng: `npx tsx scripts/verify-pulse.mts <ts.json>`. Số liệu khớp nghiên cứu ban đầu trên 20.000 block (344/99/58/7/0 lần kẹt vượt 30/40/45/60/90 giây; xác suất 60s/1h 8.9%, 6h 39.6%). Header dựng lại khớp mã hash ở 6 block mẫu và 5 block mới nhất. Tải 8000 block mất ~11 giây.
- 26 giờ gần nhất chỉ có 2 lần kẹt > 60s (lâu nhất 69s), nên gói 60s kiếm tiền chậm; thị trường demo 40s vẫn cần cho video.

## Ghi chú bước 5 (xong 11/11)

- Phong cách: "bảng giờ tàu" (chọn qua Impeccable). Hồ sơ ở `PRODUCT.md`, hợp đồng thiết kế ở `web/.impeccable/surfaces/app-app-page-tsx.md`. Chưa viết DESIGN.md (làm ở bước 7). Bỏ qua bước thuê agent kiểm tra lại của Impeccable vì quy tắc của bạn là không dùng subagent để tự kiểm.
- Trang: `/` giới thiệu (kết nối ví thì tự vào `/app`), `/app` bảng theo dõi + quầy bán gói + vé của tôi, `/app/pool` quỹ. Chưa kết nối ví mà vào `/app` thì bị đưa về `/`.
- Thành phần chính: đồng hồ "block cách đây N giây" (On time / Late / Stalled), biểu đồ giờ tàu + dải khoảng cách (chọn 1h/6h/26h và ngưỡng 40s/60s), danh sách lần kẹt, xác suất, quầy bán gói (approve rồi mua), vé có đóng dấu VALID/CLAIM NOW/PAID/EXPIRED, nút Claim tự tìm lần kẹt, dựng header, nộp bằng chứng.
- Chạy thử trong máy (chain giả lập, tiền test), cần 3 cửa sổ: (1) `LOCAL_BACK_HOURS=4 npx hardhat node` trong `contracts/`; (2) `FUND=0xví1,0xví2 npx hardhat run scripts/seed-local.js --network localhost` rồi `npx hardhat run scripts/miner-local.js --network localhost` (ra block 8-16s); (3) `npm run dev` trong `web/`. Tạo lần kẹt để demo: `GAP=70 npx hardhat run scripts/stall-local.js --network localhost`.
- Đã kiểm tự động đầu cuối (Playwright, ví giả lập): chưa kết nối bị đưa về `/`; kết nối xong tự vào `/app`; mua gói thị trường 40s; tạo kẹt 70s; vé hiện CLAIM NOW; Claim; nhận đúng +10 USDC; vé thành PAID; trang quỹ chạy. Bộ dò lỗi thiết kế Impeccable: 0 lỗi. tsc và lint sạch.
- Chưa kiểm: ví thật (MetaMask/Rabby) trên giao diện, vì extension Chrome không kết nối lúc làm. Nên tự thử một lần bằng ví của bạn trên localhost:3000.
- Khi deploy testnet (bước 6): đặt `NEXT_PUBLIC_CHAIN` bỏ trống, `NEXT_PUBLIC_COVER_ADDRESS` là địa chỉ mới, bỏ `NEXT_PUBLIC_RPC_URL` và `NEXT_PUBLIC_USDC_ADDRESS` (mặc định đã là QMS). Biến `NEXT_PUBLIC_DEV_SKIP_GUARD` chỉ dùng khi kiểm giao diện tự động, không đặt khi chạy thật.

## Ghi chú thay đổi luật (12/11)

- Contract `SlowBlockCover.sol` viết lại: bỏ quỹ cổ phần, bỏ giới hạn mỗi ví, bỏ phí và tiền trả cố định theo thị trường. Thêm `buyCover(marketId, stake)`, `withdraw` (chỉ chủ), `maxBuyable`, hằng số `PAYOUT_MULTIPLE = 2`. Constructor: (USDC, minStake, maxStake).
- Test: 33/33 pass (header QMS thật, giới hạn mua, sức chứa, rút tiền, quyền chủ, 2 test fuzz). Độ phủ 95%. Slither: chỉ còn cảnh báo `staticcall` có chủ đích. Deploy ~1.54 triệu gas (rẻ hơn bản cũ).
- Giao diện: bỏ trang `/app/pool`; quầy bán gói có ô nhập số tiền (0.1 đến 1 USDC) và nút nhanh; vé hiện "Paid X USDC, pays 2X USDC". Test đầu cuối: mua 1 USDC, kẹt 70s, Claim, nhận 2 USDC. Đã chạy lại và đạt.
- Cần cho bước deploy: số tiền nạp sẵn (đề xuất 1 đến 3 USDC), số USDC để tự mua thử (0.1 đến 1), và QMS để trả gas.

## Ghi chú bước 6: test và deploy (12/11)

- Bộ test Playwright: `web/e2e/` (12 test, chạy `npm run e2e` trong `web/`). Chạy trên chain Hardhat với ví giả lập (tài khoản Hardhat số 0, tiền test). Phủ: trang giới thiệu, chặn khi chưa kết nối ví, dữ liệu thật trên bảng theo dõi, kiểm số tiền mua (min 0.1, max 1), sai mạng, từ chối trong ví, mua 2 gói khác số tiền, giới hạn sức chứa, không có nút đòi tiền khi chưa kẹt, kẹt 70s rồi đòi cả 4 vé nhận đúng gấp đôi (+5.2 USDC, quỹ về 0.4), vé mua sau lần kẹt không đòi được lần cũ nhưng đòi được lần mới, điện thoại. Kết quả: 12/12 đạt. Phải dựng lại chain (seed) trước mỗi lần chạy cả bộ.
- Lỗi thật tìm ra nhờ test và đã sửa: (1) app không báo "Wrong network" khi ví ở mạng sai (đọc nhầm mạng đã cấu hình thay vì mạng thật của ví), giờ có thêm chốt chặn `chainId` lúc gửi giao dịch; (2) biểu đồ bị dẹp khi gặp một khoảng cách rất lớn, giờ trục dọc tối đa 150s; (3) dữ liệu thử có khoảng trống 100 phút ở đầu chain (lỗi của script dựng dữ liệu).
- Bản build production chạy được. Foundry 33/33. tsc, lint sạch. Bộ dò Impeccable 0 lỗi.
- DEPLOY QMS testnet (chain 19480), ví deployer `0x5aCB457616578fD84D114746da8c47FAA182cA43` (khóa ở `.env` gốc, không in ra):
  - Contract `SlowBlockCover`: `0x20C623ae1dA4C32d096443097A6d523c1B2caf60`, tx deploy `0x1814ab8b3940b4c4b4711d7b989bf0c7f890603d4f7bd277345be99fddd916c0`.
  - USDC `0xDd4D61DF875cc613E1372c78827a5F4C2741bf11`, mua 0.1 đến 1 USDC mỗi gói, trả gấp đôi.
  - 3 thị trường: 0 = kẹt >60s gói 1h, 1 = kẹt >60s gói 6h, 2 = demo kẹt >40s gói 1h.
  - Đã đọc lại từ RPC: owner, token, min/max stake, 3 thị trường đều đúng. Giao diện trỏ vào contract thật hiển thị đúng, không lỗi.
  - Thông tin lưu ở `contracts/deployments/qmsTestnet.json`, `web/.env.local` (và `.env.production.local`) có `NEXT_PUBLIC_COVER_ADDRESS`. Cấu hình chain giả lập cũ giữ ở `web/.env.local.hardhat`.
- CHƯA LÀM: contract đang rỗng (0 USDC). Ví deployer có 30 QMS và 0 USDC nên mình không nạp được. Cần bạn swap QMS sang USDC trên https://testnet.qwap.xyz rồi chuyển 1 đến 2 USDC thẳng tới địa chỉ contract. Chưa mua được gói nào thật, nên chưa thử đòi tiền bằng contract lịch sử EIP-2935 thật của QMS (đường này mới chỉ test với bản giả).
- Xem và rút tiền quỹ: `npx hardhat run scripts/pot.js --network qmsTestnet`; rút: `ACTION=withdraw AMOUNT=1 ...`.
- Chạy web trên QMS: `npm run dev` trong `web/` (đọc `web/.env.local`).

## Đổi cách làm tiền test và deploy lại (14/11)

- LÝ DO: không swap được QMS sang USDC trên QWAP (ví không hiện cửa sổ ký). Pool QWAP vẫn bình thường và mô phỏng swap từ ví vẫn chạy, nên lỗi nằm ở giao diện hoặc ví của QWAP, không phải của dự án. Đổi sang token test riêng.
- Token mới `TestUSDC` (ký hiệu pUSDC, 6 số lẻ): `faucet()` cho ai cũng nhận 10 miễn phí, `mint` chỉ chủ contract. KHÔNG phải USDC của QWAP, không có giá trị. Faucet không giới hạn số lần nên ai cũng có thể mint vô hạn (chấp nhận được trên testnet; phần thua của người mua chỉ nằm trong quỹ nhỏ).
- Giao diện: bỏ liên kết swap QWAP, thêm nút "Get 10 test USDC" trong form mua gói (chỉ hiện khi ví đã kết nối đúng mạng). Trang giới thiệu ghi "Test USDC: one button inside the app gives you 10 for free".
- DEPLOY MỚI trên QMS testnet (thay bản 12/11, bản cũ bỏ):
  - Token pUSDC: `0xb9D20116d1f388c7Df7f916f9f06F1ad5D929b9a`
  - SlowBlockCover: `0x5Df83783cEdD925eaBA9cf9E8AcAe0acd99cAdc7`, tx `0x8252a63564f95b0cb20c56acf2622621ede583e4555970c64a699477a445e31e`
  - Chủ contract/deployer `0x5aCB457616578fD84D114746da8c47FAA182cA43` có 95 pUSDC; contract được nạp sẵn 5 pUSDC; mua 0.1 đến 1 pUSDC mỗi gói, trả gấp đôi; 3 thị trường (kẹt >60s gói 1h, kẹt >60s gói 6h, demo kẹt >40s gói 1h).
  - Đã đọc lại từ RPC: tên, ký hiệu, số lẻ, chủ token, token của contract khớp pUSDC, số dư quỹ 5, 3 thị trường. Giao diện trỏ vào contract thật hiển thị đúng, không lỗi.
  - `web/.env.local`, `.env.production.local` và mặc định trong `web/lib/config.ts` đã trỏ vào địa chỉ mới. Cấu hình chain giả lập cũ ở `web/.env.local.hardhat`.
- Test: Foundry 38/38 (có 5 test mới cho token). Playwright 13/13 trên Hardhat (thêm test "người dùng mới": ví chưa có USDC, bấm faucet nhận 10, rồi mua được gói).
- `contracts/scripts/real-claim.js`: mua 1 gói demo 0.1 pUSDC bằng ví deployer rồi canh một lần kẹt thật trên QMS để đòi tiền, kiểm đường EIP-2935 thật. Chạy nền; có thể chờ tới ~1 giờ mới gặp lần kẹt.
- Mai bạn thử: `npm run dev` trong `web/`, mở http://localhost:3000, kết nối ví `0x5aCB…cA43` (đã có 95 pUSDC), hoặc ví khác rồi bấm "Get 10 test USDC".

## Video demo (14/11)

- File: `video/qms-pulse-demo.mp4` (1600x900, 3 phút 31 giây, không có tiếng, phụ đề in sẵn trong hình). Lời phụ đề dùng làm lời bình: `video/script.md`.
- Phần 1 (1:35): dữ liệu và contract THẬT trên QMS testnet, chỉ đọc. Phần 2 (1:55): luồng đầy đủ (kết nối ví, mua gói, chain kẹt, đòi tiền, faucet) trên bản sao chain chạy trong máy, vì chain thật không kẹt theo ý được. Phần 2 có ghi rõ ở thẻ đầu phần. Khi nộp phải nói rõ điều này.
- Quay lại video khi cần (ví dụ sau khi deploy lại): `web/scripts/record-demo.js` (part1 cần web chạy với `NEXT_PUBLIC_DEV_SKIP_GUARD=1` và cấu hình QMS; part2 cần hardhat node, seed-local, miner-local và web với cấu hình local; rồi `assemble`). Sau khi quay phần 2 phải khôi phục `web/.env.local` về địa chỉ QMS (copy từ `.env.production.local`).
- Còn chạy nền: `contracts/scripts/real-claim.js` (thử đòi tiền thật trên QMS qua EIP-2935).

## Testnet 2 redeploy (6/12/2026)

- Testnet 1 reset, contract cũ mất. Deploy lại cùng code.
- Token pUSDC: `0x20C623ae1dA4C32d096443097A6d523c1B2caf60`
- SlowBlockCover: `0x146211243f6381565b6c57dA9dD03a547295BA3A`, tx `0xbf37444a3d455179f63b516d66a70a7bc0115bceb79f418926d0a777221b4f8a`
- 3 market, pot 5 pUSDC. Video demo vẫn là contract Testnet 1.
