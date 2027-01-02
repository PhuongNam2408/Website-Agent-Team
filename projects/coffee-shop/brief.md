# Brief: coffee shop website with table booking

**Original request:** "Build a website introducing a coffee shop, with a form to book a table." (Làm website giới thiệu quán cà phê, có form đặt bàn)

This is the team's first real run. The user asked the coordinator to run it alone, so the coordinator chose the answers below instead of asking.

## Answers

| Question | Answer (assumed by the coordinator) |
| --- | --- |
| Who visits this page? | People nearby looking for a place to sit, mostly on a phone. They read **Vietnamese**, so all website copy is Vietnamese |
| What should they be able to do? | See what the shop is like, its drinks, hours and address, then book a table |
| What information is needed? | Name, phone, date, time, number of guests, optional note |
| Who reads the bookings? | Only the owner, and it must open in Excel |

## Facts about the shop (all invented for this trial; use these, add no others)

- Name: Quán Hiên. A small coffee shop on the veranda of an old house. 9 tables, 6 of them on the veranda, facing a starfruit tree (cây khế) in the yard.
- Open every day 7:00 to 22:00. Bookings for 7:00 to 21:00. A table is held for 15 minutes.
- Address: 12 Ngõ Ví Dụ, Hà Nội (a made-up address). Phone: 0900 000 000 (made up).
- Drinks: cà phê phin 25.000đ, nâu đá 29.000đ, bạc xỉu 32.000đ, cà phê muối 35.000đ, trà khế mật ong 35.000đ, nước ép khế 30.000đ.
- There are no photos, reviews or awards. Do not invent any.
- The website goes on the public internet, so visitors must be able to tell the shop is not real. Show this line at the top of the page and again right above the booking form: "Trang mẫu: quán này không có thật, đặt bàn chỉ để thử."

## In scope

- One page: introduction, drinks with prices, hours and address, booking form.
- Bookings are saved and survive restarts and redeployments.
- A password-protected list of bookings that opens in Excel.

## Out of scope

- Checking free tables automatically, payments, automatic messages, customer accounts. The shop calls back to confirm.

## Done when

A visitor can book a table on a phone 360 px wide, and the owner sees the booking in the list right away.
