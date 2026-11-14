# Kịch bản video QMS Pulse (phụ đề trên màn hình, có thể đọc làm lời bình)

Video: `qms-pulse-demo.mp4`, 1600x900, khoảng 3 phút 30 giây, không có tiếng. Phụ đề đã in sẵn trong hình.
Tạo lại video: xem `web/scripts/record-demo.js` (part1, part2, assemble).

## Phần 1: dữ liệu và contract thật trên QMS testnet (khoảng 1:35)

1. Thẻ tiêu đề: "QMS Pulse. Delay cover for the QMS chain. Live block timing, and cover that pays double when blocks stall."
2. "The QMS chain makes a block about every 12 seconds, but not evenly."
3. "When two blocks are far apart, everything on the chain waits."
4. "QMS Pulse shows that rhythm live, and pays you if the chain stalls while you hold a ticket."
5. "Buy 0.1 to 1 USDC of cover. If two blocks are more than the threshold apart, you receive double."
6. "No oracle and no judge: the proof is the chain's own block headers."
7. "The limits are written on the page: block times are set by the block producer, so the main market only pays above 60 seconds."
8. "Part 1: live data and the live contract on QMS testnet."
9. "Reading the last 8,000 blocks straight from the QMS RPC (sped up)."
10. "How long ago the last block arrived. Normal is about 12 seconds."
11. "The timetable: a healthy chain climbs in a straight line, a flat red run is a stall."
12. "Switch the window to 6 or 26 hours, and the stall threshold to 40 or 60 seconds."
13. "Key figures from real blocks: average gap, the slowest 1 in 100, the longest gap, and how often a 1 hour cover would have paid."
14. "On the right: the cover desk reads three markets live from the contract on QMS testnet."
15. "Each ticket pays double what you paid, from a pot the contract holds. The pot is shown here."
16. "Contract 0x5Df8...Adc7 on QMS testnet, chain ID 19480."
17. "Next: the full flow, on a local replica of the chain so a stall can be triggered on demand."

## Phần 2: luồng đầy đủ trên chain giả lập (khoảng 1:55)

Lưu ý khi nói: phần này quay trên bản sao chain chạy trong máy để ép được lần kẹt. Chain thật không kẹt theo ý mình được. Cùng một contract đang chạy trên QMS testnet.

1. Thẻ: "Full flow. Recorded on a local replica of the QMS chain, so a stall can be triggered on demand. The same contract is live on QMS testnet."
2. "Step 1: connect a wallet. MetaMask and Rabby are supported."
3. "Connected. You land on the dashboard."
4. "This replica chain already had two stalls: 1:11 and 1:03."
5. "Step 2: buy cover on the 40 second demo market."
6. "Choose how much to pay, from 0.1 to 1 USDC."
7. "Pay 0.5 USDC. If the chain stalls, you receive 1 USDC."
8. "Cover steps are explicit: connect, allow the payment, then buy."
9. "Payment allowed. Now buy the cover."
10. "Your ticket appears. It starts protecting 3 blocks after purchase."
11. "Waiting 3 blocks for the cover to start (sped up)."
12. "The ticket is now valid. If two blocks come more than 40 seconds apart, it pays."
13. "Step 3: the chain stalls. We trigger a 70 second gap on the replica."
14. "The chain stalls for 70 seconds (simulated)."
15. "The stall shows up in the timetable, and the ticket finds it by itself."
16. "It says CLAIM NOW, with the exact blocks and the gap."
17. "Step 4: claim. The app builds the proof from the two block headers."
18. "The contract checks both headers against the chain's own block hashes, then pays."
19. "Paid: 1 USDC for a 0.5 USDC ticket. No oracle, no judge, no claims form."
20. "New here with no test USDC? One button gives you 10 for free."
21. "Ten test USDC, straight from the app. No swap needed."
22. Thẻ kết: "QMS Pulse. Live on QMS testnet, cover contract 0x5Df8...Adc7. Built for the QMS Builder Program."
