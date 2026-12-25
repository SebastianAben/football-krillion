# PB07 Spec: Skin Roster and Signature Celebrations

> **Status:** done on 25 Dec 2026. The owner approved the roster, animal bodies (option B) and every picture. All 14 skins and celebrations are in the game; pictures: `docs/pb07-proof/`.
> **Sources:** PRD §4.4, §5, F04, §11; `docs/pb06-modular-skin-rig-spec.md`.
> **Not here:** gacha, shards and category filter (PB08), Casual bonus (PB09), Christmas skins (PB15), visible skin effects.

## 1. Roster (14)

"Homage" is internal. The game shows only the English alias; the Locker Room sign fits 12 characters, number included and the space not counted.

| # | Alias | Category | Homage | No. | Shirt | Rarity | Head |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Playmaker | direct | Messi | 10 | sky/white stripes | SR | exists |
| 2 | Sky Seven | direct | Ronaldo | 7 | white | SSR | new hair |
| 3 | Samba Star | direct | Ronaldinho | 10 | yellow | SR | new hair, headband |
| 4 | Cool Blue | direct | Palmer | 20 | blue | R | new hair |
| 5 | Bear | animal | Messi | 10 | blue | R | exists |
| 6 | Penguin | animal | Cruyff | 14 | orange | C | new |
| 7 | Gorilla | animal | Haaland | 9 | light blue | C | new |
| 8 | Crimson Imp | club | Man United | 7 | red | SSR | exists |
| 9 | Dino Blast | club | Arsenal | 12 | red | C | new, violet so it stays clear of the grass |
| 10 | Blue Lion | club | Chelsea | 8 | dark blue | C | new, mane |
| 11 | Royal Guard | club | Real Madrid | 5 | white | R | new, open helmet and crown |
| 12 | Wildcat | crossover | Barça + Yamal | 19 | red/blue stripes | UR | exists |
| 13 | Boxer Imp | crossover | Man United + Rooney | 10 | black | SR | Imp with a headguard |
| 14 | Red Heron | crossover | Liverpool + Salah | 11 | red | SSR | new, dark curls |

- Per rarity: C 4, R 3, SR 3, SSR 3, UR 1. The four sample skins keep their number, shirt and rarity.
- Shorts stay navy for the whole striker team: rivals wear white shorts, and that tells the teams apart.
- The rival kit rule was run on every shirt above. It picks red for 1–5, 7, 10, 11 and 13, yellow for 8, 9, 12 and 14, blue for 6.

### 1a. Batch 2 data

| Skin | Id | Head layer | Shirt | Second colour | Celebration family |
| --- | --- | --- | --- | --- | --- |
| Blue Lion #8 | `skin-blue-lion` | `head_blue_lion` | `#14286E` | `#F2C230` | `club_lion` |
| Royal Guard #5 | `skin-royal-guard` | `head_royal_guard` | `#F7F7F2` | `#D9A62E` | `club_royal` |
| Boxer Imp #10 | `skin-boxer-imp` | `head_boxer_imp` | `#26262E` | `#DA291C` | `crossover_boxer` |
| Red Heron #11 | `skin-red-heron` | `head_red_heron` | `#C2182B` | `#F4C430` | `crossover_heron` |

## 2. Signatures (one per skin, shown in #10–#14)

| Skin | Signature | Story | New poses |
| --- | --- | --- | --- |
| Playmaker | Skyward Point | looks up, both index fingers to the sky | 1 |
| Sky Seven | Air Spin Leap | run, jump, half turn, lands with the back to the camera, arms down and wide | 3 |
| Samba Star | Samba Shimmy | hips left and right | 2 |
| Cool Blue | Shivering Shrug | hugs himself and rubs his arms | 2 |
| Bear | Grizzly Roar | crouches, rises with claws up and roars | 2 |
| Penguin | Belly Slide | dives and slides on the belly | 2 |
| Gorilla | Chest Drum | beats the chest with both fists in turn | 2 |
| Crimson Imp | Trident Salute | plants a trident and salutes | 2 + trident |
| Dino Blast | Dino Stomp | stomps left and right, dust flies | 2 |
| Blue Lion | Lion Pounce | low crouch, then leaps at the camera | 1 |
| Royal Guard | Royal Bow | drops to one knee, fist on the chest | 2 |
| Wildcat | Paw Swipe | two quick swipes at the camera | 2 |
| Boxer Imp | Knockout Drop | two jabs, then falls on his back | 3 |
| Red Heron | One-Leg Zen | stands still on one leg, wings together | 2 |

About 28 new poses. Each is baked only for the skin that uses it, in its own small sheet, so the shipped sheets do not change. #13 and #14 need them at the scene sizes too.

## 3. Animal bodies (owner decision)

- **A.** Human body, animal head, coloured limbs. This is what the Wildcat has now.
- **B (recommended).** A plus animal parts: paws, flippers or claws, tail, belly. Same pose skeleton, so the clips keep their timing and contact points; the outline grows a little, so C1–C12 must run again.
- **C.** A full body per animal. Every clip has to be tuned and checked again.

## 4. Order of work

1. Pilot: Sky Seven (human) and Penguin (animal), heads and signatures, pictures for the owner.
2. The other seven new heads and the headguard, in two batches, pictures first.
3. The other twelve signatures, in batches.
4. Skin data, Locker Room, allocator test for every number in the roster (0 duplicates in the striker's team), C1–C12, number and face tests, phone and desktop check.
