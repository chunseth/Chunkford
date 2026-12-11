// Words for Chunknames, written for the Card Room. Each line is a theme and the words that fit it.
// A word can sit under several themes, which is what makes a clue risky. Bots use the theme names
// as clues and guess the words listed under a clue, so they play by association, not by reading the key.
// Theme names never appear on the board themselves.
const THEMES = `
ocean: whale coral tide anchor shell wave reef shark sailor island
space: rocket comet planet moon orbit alien star galaxy crater astronaut
kitchen: oven spoon kettle pan whisk fork toaster apron recipe fridge
farm: barn tractor cow hay goat chicken fence corn pig scarecrow
music: guitar drum piano band note choir trumpet violin concert record
sports: ball goal coach bat net helmet referee stadium trophy whistle
weather: storm thunder rain snow cloud fog rainbow tornado hail breeze
winter: snow ice sled mitten scarf igloo penguin frost fireplace cocoa
forest: tree bear owl moss cabin deer pine mushroom wolf trail
royal: king queen knight tower moat dragon crown throne sword shield
pirate: ship treasure parrot map anchor hook island cannon plank flag
school: teacher pencil desk bus test chalk locker recess book backpack
money: bank coin wallet check gold safe cash loan tip penny
cards: ace deck joker king queen jack club heart diamond spade
garden: rose seed shovel hose tulip bee worm soil fence vine
circus: clown tent lion juggler tightrope ring elephant acrobat cannon popcorn
movie: screen ticket popcorn star director camera trailer scene script theater
doctor: nurse needle cast pill hospital bandage fever shot chart patient
car: tire wheel engine horn trunk seat mirror gas brake key
birds: eagle feather nest egg wing beak robin crow duck penguin
bugs: ant bee beetle fly moth cricket butterfly ladybug mosquito spider
water: river lake rain ice pool fountain bottle wave bath well
night: moon star owl bat dream pillow candle lantern shadow ghost
halloween: ghost pumpkin witch mask candy spider bat skeleton broom cauldron
beach: sand towel umbrella wave crab sunscreen shell bucket surf pier
party: cake balloon gift candle dance invite confetti punch mask piano
breakfast: egg toast pancake bacon cereal coffee juice waffle syrup milk
dessert: cake pie cookie candy cream sundae fudge cherry sprinkle brownie
fruit: apple banana cherry grape lemon orange peach pear plum melon
jungle: monkey vine tiger parrot snake river jaguar canopy frog banana
desert: cactus camel sand dune oasis scorpion sun mirage pyramid lizard
egypt: pyramid mummy camel pharaoh sphinx river tomb sand gold scarab
tech: computer phone mouse robot battery screen wire laser chip keyboard
clothes: shirt sock hat boot glove belt jacket dress button pocket
office: desk stapler meeting boss email printer chair file clip lunch
travel: suitcase passport plane hotel map train ticket airport tour souvenir
railroad: track station ticket engine whistle tunnel bridge conductor caboose coal
blaze: match flame smoke ash candle dragon torch chimney spark camp
magic: wand wizard spell hat rabbit card potion cape trick crystal
fairytale: giant troll witch castle prince frog slipper beanstalk wolf mirror
dog: bone leash collar bark puppy fetch tail paw ball kennel
cat: whisker yarn mouse purr kitten paw tail claw litter lion
chess: king queen knight bishop rook pawn board check castle clock
art: paint brush canvas museum statue frame crayon sketch clay easel
library: page cover novel chapter author poem story letter spine book
body: arm heart hand nose knee back spine tooth eye foot
tools: hammer nail saw drill wrench screw ladder tape glue level
city: tower bridge subway taxi park mall street skyscraper traffic alley
detective: clue badge mystery lock witness fingerprint alibi trail file magnifier
spy: agent code mask secret disguise gadget mission cipher mole tuxedo
time: clock watch hour minute calendar alarm season date century sand
golf: club ball hole tee iron green cart flag course eagle
baseball: bat glove base pitcher diamond plate strike fan cap inning
poker: chip bluff pot flush river blind dealer table ante fold
casino: dice chip slot roulette card jackpot dealer table bet wheel
garage: tire ladder bike lawnmower shelf paint hose box wrench drill
bathroom: towel soap mirror bath brush sink tub shampoo toilet sponge
camping: tent fire lantern marshmallow trail map backpack canoe compass bear
`.trim().split('\n').map(line => {
  const [name, words] = line.split(':');
  return { name: name.trim(), words: words.trim().split(/\s+/) };
});

export { THEMES };
// Every word that can land on the board, once each.
export const WORDS = [...new Set(THEMES.flatMap(t => t.words))];
// word -> the themes it sits under.
export const TAGS = new Map(WORDS.map(w => [w, THEMES.filter(t => t.words.includes(w)).map(t => t.name)]));
