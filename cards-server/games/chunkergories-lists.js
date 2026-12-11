// Chunkergories lists: the letters a round can use and every category, written for the Card Room.
// Each category carries a few answers the bots can pick from, keyed by their first letter.
// The bots only answer when they know a word, so letters with no word here are just harder for them.

// Letters that have plenty of words. Q, U, V, X, Y and Z are left out.
export const LETTERS = 'ABCDEFGHIJKLMNOPRSTW'.split('');

const RAW = [
  ['Things in a kitchen', 'apron, blender, colander, dish soap, egg timer, fridge, grater, hot pad, ice tray, jar, kettle, ladle, mixer, napkin, oven, pan, rolling pin, spatula, toaster, whisk'],
  ['Pizza toppings', 'artichoke, bacon, cheese, eggplant, feta, garlic, ham, italian sausage, jalapenos, kale, mushrooms, olives, pepperoni, ricotta, spinach, tomatoes, pineapple, onions, meatballs, basil'],
  ['Zoo animals', 'alligator, bear, camel, emu, elephant, flamingo, giraffe, hippo, iguana, jaguar, koala, lion, meerkat, ostrich, penguin, rhino, seal, tiger, walrus, zebra'],
  ['Things that are cold', 'avalanche, blizzard, cooler, dry ice, freezer, glacier, hail, ice, iceberg, lemonade, milkshake, north pole, outer space, popsicle, refrigerator, snow, tundra, winter, ice cream, frost'],
  ['Sports', 'archery, baseball, cricket, diving, fencing, golf, hockey, ice skating, judo, karate, lacrosse, motocross, netball, polo, rugby, soccer, tennis, wrestling, bowling, badminton'],
  ['Things with wheels', 'ambulance, bicycle, car, dolly, forklift, go kart, hand truck, jeep, kick scooter, limo, minivan, office chair, pickup truck, roller skates, skateboard, tractor, wagon, wheelbarrow, bus, stroller'],
  ['Fruits', 'apple, banana, cherry, date, elderberry, fig, grape, honeydew, jackfruit, kiwi, lemon, mango, nectarine, orange, peach, raspberry, strawberry, tangerine, watermelon, blueberry'],
  ['Vegetables', 'asparagus, broccoli, carrot, daikon, eggplant, fennel, green beans, horseradish, jicama, kale, lettuce, mushroom, napa cabbage, onion, potato, radish, spinach, turnip, watercress, celery'],
  ['Things at the beach', 'anchor, bucket, crab, dune, flip flops, hermit crab, ice cream truck, jellyfish, kite, lifeguard, ocean, pail, rocks, sand, towel, waves, seashell, sunscreen, umbrella, boardwalk'],
  ['Jobs', 'accountant, baker, carpenter, dentist, electrician, firefighter, gardener, hairdresser, inspector, janitor, lawyer, mechanic, nurse, optometrist, plumber, roofer, surgeon, teacher, welder, pilot'],
  ['Things in a classroom', 'backpack, chalkboard, desk, eraser, folder, globe, highlighter, locker, marker, notebook, pencil, ruler, stapler, teacher, whiteboard, calculator, crayons, glue stick, map, tissues'],
  ['Breakfast foods', 'avocado toast, bagel, cereal, donut, eggs, french toast, granola, hash browns, jam, muffin, oatmeal, pancakes, sausage, toast, waffles, bacon, crepes, grits, omelet, yogurt'],
  ['Things that fly', 'airplane, bat, crow, drone, eagle, frisbee, goose, helicopter, jet, kite, ladybug, moth, owl, parrot, rocket, sparrow, wasp, butterfly, hot air balloon, blimp'],
  ['Card or board games', 'backgammon, checkers, chess, dominoes, go fish, hearts, mahjong, old maid, poker, rummy, solitaire, spades, war, bunco, euchre, cribbage, gin rummy, president, farkle, bridge'],
  ['Colors', 'amber, blue, crimson, denim, emerald, fuchsia, green, hazel, indigo, jade, khaki, lavender, magenta, navy, orange, purple, red, silver, teal, white'],
  ['Countries', 'australia, brazil, canada, denmark, egypt, france, germany, hungary, india, japan, kenya, laos, mexico, norway, oman, peru, russia, spain, thailand, wales'],
  ['US states', 'alabama, california, delaware, florida, georgia, hawaii, idaho, kansas, louisiana, maine, nevada, ohio, pennsylvania, rhode island, south dakota, texas, washington, arizona, iowa, oregon'],
  ['Cities', 'atlanta, boston, chicago, denver, el paso, fresno, glasgow, houston, istanbul, jakarta, kyoto, london, miami, nashville, orlando, paris, rome, seattle, tokyo, wichita'],
  ['Weekend plans', 'bowling, camping, dancing, eating out, fishing, gardening, hiking, ice skating, jogging, karaoke, laundry, movies, napping, picnic, reading, shopping, thrifting, walking, brunch, road trip'],
  ['Sticky things', 'bubble gum, caramel, duct tape, fly paper, glue, honey, jam, lollipop, maple syrup, peanut butter, sap, tape, taffy, cotton candy, slime, molasses, gum, syrup, band aid, stickers'],
  ['Body parts', 'ankle, back, chin, elbow, finger, gums, heart, jaw, knee, lung, mouth, nose, palm, ribs, shoulder, toe, wrist, eyebrow, hip, neck'],
  ['Things in a bathroom', 'bath mat, comb, floss, hair dryer, loofah, mirror, plunger, razor, soap, toothbrush, washcloth, towel, shampoo, sink, toilet, tub, lotion, deodorant, brush, mouthwash'],
  ['Musical instruments', 'accordion, banjo, cello, drums, flute, guitar, harp, kazoo, lute, mandolin, oboe, piano, recorder, saxophone, trumpet, tuba, bagpipes, clarinet, harmonica, triangle'],
  ['Things you take camping', 'axe, backpack, cooler, flashlight, hammock, knife, lantern, matches, pillow, rope, sleeping bag, tent, water bottle, bug spray, compass, firewood, map, marshmallows, hatchet, stove'],
  ['Desserts', 'apple pie, brownie, cupcake, donut, eclair, fudge, gelato, ice cream, jello, key lime pie, lemon bars, macaron, pudding, rice pudding, sundae, tiramisu, cheesecake, cookies, pie, trifle'],
  ['Things that make noise', 'alarm clock, baby, car horn, doorbell, fireworks, gong, hammer, jackhammer, kettle, lawnmower, motorcycle, phone, rooster, siren, thunder, whistle, drum, dog, blender, train'],
  ['Boys’ names', 'aaron, ben, carlos, david, ethan, frank, george, henry, isaac, jack, kevin, luke, mike, noah, oscar, paul, ryan, sam, tom, will'],
  ['Girls’ names', 'anna, bella, chloe, dana, emma, faith, grace, hannah, ivy, julia, kate, lily, mia, nora, olivia, paige, rose, sara, tara, wendy'],
  ['Things in a garage', 'bike, car, drill, extension cord, garden hose, hammer, jumper cables, kayak, ladder, mop, nails, oil, paint, rake, shovel, toolbox, wrench, workbench, sled, air pump'],
  ['Dog breeds', 'akita, beagle, chihuahua, dachshund, english bulldog, french bulldog, golden retriever, husky, irish setter, jack russell, labrador, maltese, newfoundland, poodle, rottweiler, shih tzu, terrier, whippet, boxer, pug'],
  ['Round things', 'apple, ball, coin, donut, earth, frisbee, globe, hula hoop, lollipop, marble, orange, pizza, ring, sun, tire, wheel, bagel, moon, cookie, plate'],
  ['Green things', 'avocado, broccoli, cucumber, dollar bill, emerald, frog, grass, jade, kiwi, lime, mint, olive, pickle, spinach, turtle, lettuce, peas, leaf, celery, alien'],
  ['Red things', 'apple, blood, cherry, fire truck, heart, ketchup, ladybug, lobster, rose, ruby, stop sign, tomato, watermelon, strawberry, brick, cardinal, lipstick, radish, raspberry, valentine'],
  ['Things you can’t live without', 'air, bed, coffee, food, family, friends, home, internet, love, money, oxygen, phone, sleep, toothbrush, water, music, glasses, keys, wifi, shoes'],
  ['Superpowers', 'flying, healing, invisibility, laser eyes, mind reading, night vision, super speed, teleporting, weather control, time travel, shape shifting, x ray vision, super strength, breathing underwater, freezing, fire, ice powers, jumping, kinetic blasts, regeneration'],
  ['Birthday party things', 'balloons, cake, candles, decorations, friends, games, hats, ice cream, music, noisemakers, presents, streamers, wrapping paper, pinata, cards, party favors, juice, karaoke, lemonade, songs'],
  ['Things in a toolbox', 'allen wrench, bolts, clamp, drill bit, file, hammer, knife, level, measuring tape, nails, pliers, screwdriver, tape, wrench, saw, washers, glue, flashlight, pencil, gloves'],
  ['Car parts', 'axle, brakes, clutch, dashboard, engine, fender, glovebox, hood, ignition, lights, mirror, pedal, radio, seatbelt, tires, windshield, bumper, horn, muffler, trunk'],
  ['Bugs', 'ant, beetle, cricket, dragonfly, earwig, firefly, grasshopper, hornet, katydid, ladybug, mosquito, praying mantis, roach, stink bug, termite, wasp, bee, flea, gnat, moth'],
  ['Ocean animals', 'anglerfish, barracuda, clam, dolphin, eel, flounder, grouper, hammerhead, jellyfish, krill, lobster, manta ray, narwhal, octopus, pufferfish, ray, shark, tuna, whale, starfish'],
  ['Clothing', 'apron, belt, coat, dress, earmuffs, flannel, gloves, hat, jeans, khakis, leggings, mittens, necktie, overalls, pajamas, robe, socks, t shirt, windbreaker, hoodie'],
  ['Things at a grocery store', 'apples, bread, cereal, deli, eggs, flour, grapes, ham, juice, ketchup, lettuce, milk, noodles, oranges, pasta, rice, soup, tortillas, water, cart'],
  ['Halloween things', 'bats, candy, costume, ghost, haunted house, jack o lantern, mask, pumpkin, skeleton, trick or treat, witch, broom, cauldron, fangs, mummy, owl, spider, tombstone, werewolf, zombie'],
  ['Winter holiday things', 'candy cane, elf, gingerbread, hot cocoa, icicle, lights, mittens, ornament, presents, reindeer, snowman, tinsel, wreath, sled, cookies, eggnog, fireplace, garland, menorah, stocking'],
  ['Things you plug in', 'air fryer, blender, charger, fan, hair dryer, iron, kettle, lamp, microwave, oven, printer, radio, space heater, toaster, washing machine, dryer, computer, tv, vacuum, freezer'],
  ['Things with buttons', 'calculator, doorbell, elevator, game controller, jacket, keyboard, microwave, phone, remote, shirt, thermostat, coat, blouse, mouse, alarm clock, radio, cardigan, vending machine, walkie talkie, oven'],
  ['Snacks', 'almonds, chips, crackers, fries, granola bar, hummus, jerky, nachos, popcorn, pretzels, trail mix, cheese, apple slices, beef jerky, cookies, grapes, kettle corn, licorice, muffin, waffle fries'],
  ['Farm things', 'barn, cow, ducks, eggs, fence, goat, hay, lamb, mud, pig, rooster, sheep, tractor, horse, chickens, corn, silo, plow, well, scarecrow'],
  ['Soft things', 'blanket, cotton, feather, kitten, marshmallow, pillow, rabbit, slippers, teddy bear, wool, fleece, fur, puppy, scarf, sweater, towel, cloud, down jacket, robe, moss'],
  ['Things in a wallet', 'cash, driver license, gift card, id, money, photo, receipt, ticket, coupon, credit card, bank card, business card, library card, coins, insurance card, stamps, punch card, keys, notes, lottery ticket'],
  ['Things that are hot', 'asphalt, bonfire, campfire, desert, embers, fire, grill, habanero, iron, jalapeno, kettle, lava, magma, oven, pepper, radiator, sun, toaster, wasabi, stove'],
  ['Words a coach yells', 'again, breathe, catch, defense, eyes up, faster, go, hustle, jump, kick, let’s go, move, now, offense, pass, run, shoot, timeout, win, block'],
  ['Things in a bedroom', 'alarm clock, bed, closet, dresser, fan, guitar, hamper, jewelry box, lamp, mirror, nightstand, pillow, rug, sheets, teddy bear, window, blanket, curtains, desk, posters'],
  ['Things at a hospital', 'ambulance, bandage, cast, doctor, elevator, flowers, gown, heart monitor, iv, jello, lab, medicine, nurse, oxygen, patient, scrubs, stethoscope, thermometer, wheelchair, x ray'],
  ['Restaurant words', 'appetizer, booth, check, dessert, entree, fork, grill, host, ice water, kitchen, linen, menu, napkin, order, plate, reservation, server, tip, waiter, salad']
];

const ARTICLE = /^(the|a|an)\s+/i;
// The letter an answer starts with, after a leading "the", "a" or "an" and any accents.
export function firstLetter(text) {
  const core = String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(ARTICLE, '').replace(/^[^a-z0-9]+/i, '');
  return core ? core[0].toUpperCase() : '';
}

export const CATEGORIES = RAW.map(([name, words]) => {
  const byLetter = {};
  for (const word of words.split(',').map(w => w.trim()).filter(Boolean)) (byLetter[firstLetter(word)] ||= []).push(word);
  return { name, byLetter };
});
