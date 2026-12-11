// Word list for Imposter. Edit freely: add a category, add words, take words out.
//
// Each line is one secret word. After a colon you can list a few clue words that bots use
// when they play, like 'pizza: cheese, slice, oven'. The clue words are optional, so a plain
// 'pizza' works too (bots just give vaguer clues for it).
//
// In decoy mode the imposter gets another word from the same category, so keep words in a
// category close enough to be mixed up.

// The family's own words. With "Any category" picked, a round uses one of these about
// FAMILY_SHARE of the time (0.1 is 1 round in 10); the rest of the time it uses the everyday lists.
export const FAMILY = {
  Family: ['Jon', 'Justin', 'Ellie', 'Emma', 'Seth', 'Jade', 'Momo', 'Dodo', 'Cam', 'Cici', 'Merideth', 'Erin', 'Fran', 'Emerie', 'Elliot'],
  'Family pets': ['Bapse', 'Kewpie', 'Rory', 'Charlotte', 'Shoyu', 'Ookie', 'Odette', 'Moco', 'Loco', 'Jammie', 'Jelly', 'Sienna']
};
export const FAMILY_SHARE = 0.1;
// Words players suggested at the end of a round (this table's first, then saved ones) fill
// SUGGESTED_SHARE of "Any category" rounds when there are any; everyday words fill the rest.
// So with suggestions waiting: 10% family, 60% suggested, 30% everyday.
export const SUGGESTED_SHARE = 0.6;

export const EVERYDAY = {
  Food: [
    'pizza: cheese, slice, oven, crust',
    'taco: shell, salsa, tuesday, crunchy',
    'pancakes: syrup, breakfast, stack, flip',
    'spaghetti: noodles, sauce, meatballs, twirl',
    'ice cream: cone, scoop, cold, sprinkles',
    'popcorn: movie, butter, pop, kernel',
    'burger: bun, patty, grill, fries',
    'sushi: rice, fish, roll, chopsticks',
    'cereal: bowl, milk, crunch, morning',
    'cookie: chocolate, bake, jar, crumbs',
    'banana: yellow, peel, monkey, bunch',
    'sandwich: bread, lunch, slice, deli',
    'soup: bowl, spoon, hot, broth',
    'donut: glazed, hole, sprinkles, coffee',
    'birthday cake: candles, frosting, party, slice'
  ],
  Places: [
    'beach: sand, waves, towel, sunscreen',
    'library: books, quiet, shelves, borrow',
    'airport: plane, gate, luggage, security',
    'hospital: doctor, nurse, bed, emergency',
    'school: teacher, desk, homework, bell',
    'grocery store: cart, aisle, checkout, produce',
    'movie theater: screen, popcorn, tickets, seats',
    'gym: weights, sweat, treadmill, workout',
    'zoo: animals, cages, tickets, giraffe',
    'campground: tent, fire, marshmallows, woods',
    'park: swings, grass, bench, picnic',
    'restaurant: menu, waiter, table, tip',
    'farm: barn, tractor, cows, hay',
    'bowling alley: pins, strike, shoes, lanes',
    'water park: slides, pool, splash, tube'
  ],
  Animals: [
    'dog: bark, fetch, leash, puppy',
    'cat: meow, purr, whiskers, litter',
    'elephant: trunk, tusks, huge, gray',
    'penguin: ice, waddle, tuxedo, cold',
    'giraffe: neck, tall, spots, leaves',
    'shark: fin, teeth, ocean, bite',
    'horse: saddle, gallop, hay, ride',
    'owl: hoot, night, wise, feathers',
    'frog: hop, pond, green, croak',
    'monkey: banana, swing, trees, tail',
    'snake: slither, hiss, scales, venom',
    'bear: hibernate, honey, claws, grizzly',
    'turtle: shell, slow, pond, reptile',
    'chicken: eggs, cluck, farm, feathers',
    'dolphin: ocean, smart, flipper, splash'
  ],
  'Around the house': [
    'couch: sit, cushions, comfy, nap',
    'toothbrush: teeth, bristles, bathroom, paste',
    'fridge: cold, food, door, magnets',
    'pillow: sleep, soft, bed, fluffy',
    'microwave: heat, beep, popcorn, minutes',
    'lamp: light, bulb, switch, shade',
    'vacuum: clean, carpet, loud, dust',
    'remote: buttons, channel, tv, batteries',
    'mirror: reflection, glass, bathroom, look',
    'laundry basket: clothes, dirty, wash, socks',
    'blanket: warm, cozy, bed, soft',
    'oven: bake, hot, kitchen, timer',
    'doorbell: ring, door, visitor, button',
    'trash can: garbage, lid, smell, bag',
    'alarm clock: wake, morning, snooze, beep'
  ],
  'Sports and games': [
    'basketball: hoop, dribble, court, dunk',
    'soccer: goal, kick, field, cleats',
    'baseball: bat, glove, pitcher, diamond',
    'football: touchdown, helmet, tackle, quarterback',
    'swimming: pool, laps, goggles, stroke',
    'tennis: racket, net, serve, court',
    'golf: club, hole, tee, putt',
    'hide and seek: count, find, seeker, closet',
    'chess: king, queen, checkmate, board',
    'bowling: pins, strike, lane, spare',
    'skiing: snow, slope, poles, mountain',
    'tag: chase, run, tagged, playground'
  ],
  Jobs: [
    'doctor: hospital, patient, stethoscope, sick',
    'teacher: school, class, homework, students',
    'firefighter: fire, hose, truck, ladder',
    'chef: kitchen, cook, knife, recipe',
    'pilot: plane, cockpit, fly, airport',
    'dentist: teeth, floss, drill, checkup',
    'police officer: badge, siren, arrest, patrol',
    'farmer: crops, tractor, barn, harvest',
    'astronaut: space, rocket, moon, helmet',
    'mail carrier: letters, stamps, truck, delivery',
    'barber: haircut, scissors, chair, trim',
    'lifeguard: pool, whistle, rescue, beach'
  ],
  'Getting around': [
    'car: drive, wheels, road, keys',
    'bicycle: pedal, wheels, helmet, ride',
    'airplane: fly, wings, pilot, airport',
    'train: tracks, station, conductor, whistle',
    'boat: water, sail, dock, captain',
    'bus: stop, seats, driver, route',
    'skateboard: tricks, wheels, ramp, ollie',
    'helicopter: blades, hover, fly, pilot',
    'scooter: kick, ride, wheels, handlebars',
    'school bus: yellow, kids, stop, morning'
  ],
  'Things you wear': [
    'hat: head, cap, brim, sun',
    'sneakers: shoes, laces, run, feet',
    'pajamas: sleep, comfy, night, bed',
    'sunglasses: sun, eyes, shade, beach',
    'jacket: warm, zipper, coat, cold',
    'socks: feet, pair, drawer, warm',
    'swimsuit: pool, beach, swim, summer',
    'backpack: school, books, zipper, carry',
    'scarf: neck, warm, winter, knit',
    'watch: time, wrist, clock, band'
  ],
  'Out in nature': [
    'rainbow: colors, rain, sky, arc',
    'volcano: lava, erupt, mountain, hot',
    'waterfall: water, cliff, splash, river',
    'snowman: carrot, snow, winter, scarf',
    'thunderstorm: lightning, rain, loud, clouds',
    'desert: sand, hot, cactus, dry',
    'mountain: climb, peak, snow, tall',
    'forest: trees, woods, leaves, hike',
    'island: ocean, beach, palm, sand',
    'moon: night, sky, full, crater'
  ]
};

// Every category, family ones first.
export const CATEGORIES = { ...FAMILY, ...EVERYDAY };

// What bots say when they have no clue words for a word (names, custom words, plain entries).
export const VAGUE_CLUES = ['everyday', 'classic', 'common', 'familiar', 'normal', 'popular', 'useful', 'fun', 'nice', 'big', 'small', 'old'];

function parse(entry) {
  const [word, hints = ''] = String(entry).split(':');
  return { word: word.trim(), hints: hints.split(',').map(h => h.trim().toLowerCase()).filter(Boolean) };
}

const parsed = list => Object.fromEntries(Object.entries(list)
  .map(([name, words]) => [name, words.map(parse).filter(w => w.word)])
  .filter(([, words]) => words.length >= 2));

// { category: [{ word, hints }] }, with categories of fewer than 2 words left out.
export const WORDS = parsed(CATEGORIES);
export const FAMILY_WORDS = parsed(FAMILY);
export const EVERYDAY_WORDS = parsed(EVERYDAY);
