# The Brass Booth — Visual Redesign Prompt (Nov 18, 2026)

## Goal

Redesign the LOOK of The Brass Booth only. The app works; it looks generic. Make it look like something a witch would get excited about opening. Finished artifact at the end of this run: the same app, same features, same behavior — with a visual identity that commits to its world — built, tested, and deployed.

## Safety first

Before changing anything, commit the current working tree exactly as-is (init git if needed, initial commit of the whole tree). The redesign lands on top of that commit so it can be reverted cleanly.

## Scope: look only

Change styling, layout polish, and presentation components. Touch nothing else:

- No logic changes: readings, tarot, decks, quiz, diary, ephemeris, interview, and summary flows behave exactly as they do now.
- No Firebase changes: no AI Logic, Firestore, App Check, rules, models, or config changes.
- No copy changes: Brassmaster voice, roast voice, strict mode, and all reading text stay as-is.
- No feature adds or removals: 18+ gate, deck picker, Ouija, Stargate dial, palm reading, and all screens stay.

## Style direction

Witchy + gothic + steampunk. Deep dark, candlelight gold, moon phases, ornate borders, texture, a little ritual to it. The audience test for every choice: would a witch get excited opening this?

Keep the existing identity and deepen it, do not replace it: navy base #0A0E1A, gold #C9A227, Cinzel/Inter. Tarot deck art is untouched.

Name the patterns to avoid, specifically: no generic SaaS look, no flat colored boxes with thin lines, no boxy buttons, no default browser date inputs on mobile, no light-mode look, no emoji as decoration.

## The redesign, numbered

1. **Top navigation bar:** brass background across the top. Nav buttons in brass. The active tab glows — a visible lit state that marks which tab the player is on.
2. **Buttons, everywhere:** pill-shaped, not boxes. Softer, tactile, consistent across every screen.
3. **Content cards and boxes:** brass backgrounds with black chiseled/engraved-looking text, like lettering carved into metal. Brass is the surface; the text is dark and engraved, not brass font on dark.
4. **Mobile age picker:** the custom age picker works on desktop web but falls back to the phone's plain native date picker on mobile. Replace the mobile fallback with a touch-native scroll/wheel picker that matches the desktop picker's feel — same cool factor, built for thumbs.
5. **Depth and atmosphere, throughout:** layered surfaces, glow, texture, and motion where it fits the ritual feel — applied consistently, not one flashy screen and plain ones elsewhere. Every screen carries the same world.

## Verification and deploy

1. `npm run build` passes and `npm run test` passes (69 tests, all green).
2. Deploy with the normal flow (`npm run deploy`) and verify the live site returns 200.
3. Check back with: the live URL, what changed screen by screen, test counts, and anything you had to decide that this prompt did not specify.
