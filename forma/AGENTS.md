# Working agreement

- Read README.md and HANDOFF.md. Follow the user's requested scope first.
- Edit source. Regenerate Forma.html with npm run build. Keep it self-contained. No API keys, runtime AI calls, required remote fonts, accounts or external model requests.
- Keep quantitative rules pure in physics.js and cover units, limits and examples in physics.test.js. Labels must distinguish a measured quantity from a schematic animation. The audience is assumed to be middle-school learners.
- Preserve touch rotation, keyboard controls, pause and an alternative to selecting small meshes. Test at 390 × 844 and 1200 × 800. Keep the app usable offline.
- Verify new science against an authoritative source and record the link and limitations. Preserve NOTICES.txt. Avoid new dependencies unless a feature requires one.
