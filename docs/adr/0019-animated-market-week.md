# ADR-0019 — Open Bell Run with an animated trading week

**Status** Proposed for learning trials. The owner approved public play on 2026-12-13.

**Date** 2026-12-13

**Deciders** Project owner for publication and programme use. Codex for the trial design.

**Related** [Completion gate](./0005-simulator-as-stage-zero-gate.md), [delivery challenge](./0017-optional-market-challenge.md), [School Cup](./0018-school-cup-practice.md)

## Context

The owner wanted an easier first sale, animated graphics and more decisions about
running a business. The delivery game starts with the allocation of trays between
two buyers. That assumes the player already understands what a sale does to stock
and cash. We want to see if a visible exchange helps a new player make the next
decision without help.

## Decision

Start new Bell Run players in a seven-day sample market. The first customer
asks for two mandazi. The player cooks and serves them. The stall receives eight
coins. The flour cost four. After taking three home, the player has 15 coins in
the tin. The player must choose a price on day two. Introduce paid advertising
on day three. Add a second pot and optional orders from day four.

The player aims to take three coins home each day and keep at least 36 by the
end of day seven. All prices, demand, payment dates and targets are game rules.
They have no standing as local commercial estimates.

| Decision | Consequence the player can check |
| --- | --- |
| Buy flour or cook now | The oldest flour goes into the pot first. Spare flour keeps its cost. Cooked leftovers spoil. |
| Set a price | Each visitor has a limit. The game shows a refusal and a stockout separately. |
| Pay for posters | Three extra visitors arrive. The receipt compares profit with the same batch and no posters. |
| Buy a pot | Nine coins leave the tin. Capacity rises from four to seven. For this week the asset keeps its cost. |
| Take an order | A reserved item cannot sell twice. Record the sale on delivery and collect cash on the stated day. The last offer pays after the target date. |

Keep sales, profit and cash separate. Deduct all flour used, including waste,
and the cost of posters from sales to get profit. A household withdrawal reduces
cash. The player can retry the latest day from the same opening position and
compare the two outcomes. Save the result before the sales animation. Let players
skip it or use reduced motion.

Keep an existing delivery save and the BR3 and BR4 invitations playable.
Use a separate local record for the solo week and each received challenge.
An MW1 invitation encodes seven daily choices. Anyone with the ticket can
reconstruct them. The game shows the first different decision after the friend
finishes. Both stalls had the same starting conditions on that day. Later demand
can differ because customers return. Preserve these rules for MW1 replays.

## Design references

These sources guided the trial. Their results do not establish that this audience
will learn, replay or share the game.

| Reference | What we used |
| --- | --- |
| [Apple on game onboarding](https://developer.apple.com/app-store/onboarding-for-games/) and [Andersen et al. on tutorial complexity](https://grail.cs.washington.edu/wp-content/uploads/2015/08/andersen2012tio.pdf) | Teach each control when it first matters. Start with a customer. |
| [Coffee Shop Game](https://github.com/theRealPadster/coffee-shop-game) and [Moonlighter](https://store.steampowered.com/app/606150/Moonlighter/) | Make the shop visible. Customers approach, buy or leave as the player changes prices. |
| [Lemonade Tycoon](https://github.com/Nezz/lemonade-tycoon/blob/master/README.md) | Give weather, purchases and prices a place in the same daily decision. |
| [OpenRCT2 campaigns](https://github.com/OpenRCT2/OpenRCT2/blob/develop/src/openrct2/management/Marketing.cpp) and [Capitalism Lab on branding](https://www.capitalismlab.com/resources/gameplay-faq/brand/) | Separate campaign visits, paid sales and repeat custom. |
| [Unknown Horizons production](https://github.com/unknown-horizons/unknown-horizons/blob/master/horizons/world/production/production.py) | Show why the stall needs both ingredients and capacity. |
| [Hay Day truck orders](https://support.supercell.com/hay-day/en/articles/truck-orders-2-2.html) and [OpenTTD delivery income](https://github.com/OpenTTD/OpenTTD/blob/master/src/economy.cpp) | Put quantity, price and payment timing in front of the player before they accept a delivery. |

## Consequences

The market uses local WebP art and one canvas. The five new art files add
about 553 kB. The portable game is about 1.17 MB. A player can play offline
after the first complete download. The service worker has its own scope.

The same week is easy to repeat and to share. It can also be memorised.
Exclude these moves, retries, invitations and totals from programme intake
and funding decisions. The season keeps its own private record. Only the
language passes to the season. A programme still needs separate approval,
consent and evidence of execution outside the game.

## Alternatives considered

A longer explanation above the existing bike controls would keep the smaller
download. It would delay the first sale and leave purchasing and pricing out.
Opening the full season gives more depth but introduces household, staff and
credit decisions together. Keep the season available from the menu and finish.

## Revisit if

Observe unaided play with consent on low-end phones. Revisit the design if
players cannot make the first sale, explain why credit sales leave cash short,
or explain when a larger pot helps. Check whether a friend opens a challenge
and discusses a different decision. Review both languages with local speakers.
Revisit the invitation and programme wording if a player expects a grant for
winning or sharing.
