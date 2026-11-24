You are working in the Brass Booth web app repo (this directory). The Brass Booth is a privacy-first AI horoscope app: an on-device interview, horoscopes, natal charts, and tarot readings, with a witchy, gothic, steampunk brass aesthetic — a brass menu bar, brass buttons that glow when active, pill-shaped buttons, brass cards with black chiseled-in text. It ships three visual themes (Brassworks, Witchy, Classic) and three tarot decks. It was designed mobile-first, and the mobile experience is finished and loved by its users.

Your task: design the desktop experience.

On desktop (viewport 1024px and wider), the app currently just stretches the mobile layout: dropdowns and bars run the full width of the monitor to hold two words, panels sit in a skinny phone column, and the wide screen goes unused. Create a real desktop design with full creative freedom over layout and composition at desktop widths. Use the width the way a desktop app should: multi-column arrangements where the content benefits, controls sized to what they hold, navigation that suits a mouse and a wide screen, hover and focus states, generous composed spacing. Every screen and feature is part of the design: the interview, horoscope, natal chart and houses, tarot draws, the oracle tab, crystals and herbs, the rune pouch, the diary, and the timing calendar. All three themes must look designed on desktop, not just the default.

Rules:
1. Below 1024px, the layout stays exactly as it is today. The phone experience is the product's home and does not change.
2. Presentation layer only: CSS, layout, and markup structure. Every feature, flow, and behavior keeps working exactly as before; the Firebase/data layer and the AI call logic stay untouched.
3. Keep the established identity at desktop sizes too: brass, witchy, gothic, steampunk; pill-shaped buttons; brass cards with black chiseled text. Invent the desktop composition, keep the soul.
4. When you are done, run the existing test suite (npm test) and make sure everything passes; fix anything your changes broke.
5. Leave your changes uncommitted in the working tree. Do not deploy, do not push, do not touch git history.
6. Finish with a short report: what you designed for desktop, screen by screen, and the test result.
