export const organs = {
  Heart: [
    "Circulatory",
    "An electrical signal starts in the right atrium. The upper chambers squeeze first, then the lower chambers pump blood to the lungs and body.",
    [0.25, 0, 0.8],
    1,
  ],
  Lungs: [
    "Respiratory",
    "Air reaches tiny sacs called alveoli. Oxygen crosses into the blood while carbon dioxide moves into the sacs to be breathed out.",
    [-0.84, 0.5, 0.48],
    -1,
  ],
  Brain: [
    "Nervous",
    "Neurons communicate using electrical signals and chemical messengers. The brainstem helps regulate breathing as carbon dioxide levels change.",
    [0.33, 3.56, 0.47],
    1,
  ],
  Liver: [
    "Digestive",
    "The liver stores glucose as glycogen and can release glucose between meals. It also makes bile, which helps digest fats.",
    [-0.87, -0.91, 0.48],
    -1,
  ],
  Stomach: [
    "Digestive",
    "Muscles churn food while acid and enzymes begin breaking down proteins. The stomach gradually releases its contents into the small intestine.",
    [0.82, -1.36, 0.61],
    1,
  ],
  Kidneys: [
    "Urinary",
    "These paired organs sit toward the back. They filter blood, return useful substances to circulation and remove waste and excess water in urine.",
    [-0.65, -2.04, -0.12],
    -1,
  ],
  Intestines: [
    "Digestive",
    "The small intestine absorbs most nutrients. The large intestine absorbs more water and helps form stool.",
    [0.48, -2.91, 0.57],
    1,
  ],
};

// The atlas includes selected structures. The skin and female reproductive
// views are separate, enlarged teaching diagrams, never registered to the atlas.
export const systems = {
  Overview: Object.keys(organs),
  Circulatory: ["Heart", "Arteries", "Veins"],
  Respiratory: ["Lungs", "Diaphragm"],
  Nervous: ["Brain", "Optic nerves"],
  Digestive: ["Stomach", "Esophagus", "Liver", "Intestines"],
  Skeletal: ["Rib cage", "Skull", "Spine", "Femurs"],
  Muscular: ["Biceps", "Pectorals", "Quadriceps"],
  Urinary: ["Kidneys", "Ureters", "Bladder"],
  Endocrine: ["Pancreas", "Pituitary", "Adrenal glands"],
  Lymphatic: ["Spleen", "Thymus"],
  Integumentary: ["Epidermis", "Dermis", "Sweat gland"],
  Reproductive: [
    "Uterus",
    "Ovaries",
    "Uterine tubes",
    "Testes",
    "Sperm ducts",
    "Prostate",
  ],
};
export const colors = [
  "#62eac9",
  "#ff808d",
  "#83c6ff",
  "#c6a3ff",
  "#ffb57d",
  "#e4d6b9",
  "#f48677",
  "#ffcc72",
  "#ed9ade",
  "#92da97",
  "#eba888",
  "#b4a4ff",
];
const basics = {
  Heart:
    "Your heart is a muscle that pumps blood. Each beat sends blood to your lungs or out to the rest of your body.",
  Lungs:
    "Your lungs take oxygen from the air and pass it to your blood. When you breathe out, you get rid of carbon dioxide.",
  Brain:
    "Your brain receives messages from your senses and sends instructions to your body. It even helps you breathe while you sleep.",
  Kidneys:
    "Your kidneys clean your blood. They turn waste and extra water into urine.",
  Stomach:
    "Your stomach squeezes and mixes food with digestive juices. It sends the mixture to your small intestine a little at a time.",
  Liver:
    "Your liver stores sugar for later. It also makes bile, a liquid that helps your body digest fats.",
  Intestines:
    "Your small intestine takes nutrients from food. Your large intestine takes in more water and forms stool.",
};
function add(name, point, side, simple, detail) {
  const system = Object.keys(systems).find((k) => systems[k].includes(name));
  organs[name] = [system, detail, point, side];
  basics[name] = simple;
}
add(
  "Arteries",
  [-0.22, 1.73, 0.08],
  -1,
  "Arteries carry blood away from your heart. Find the branches that take blood toward your head.",
  "Arteries carry blood away from the heart. Most carry oxygen-rich blood, but the pulmonary arteries carry oxygen-poor blood to the lungs.",
);
add(
  "Veins",
  [2.2, -1.18, 0],
  1,
  "Veins bring blood back to your heart. Look for the purple paths in the arms.",
  "Veins return blood to the heart. Pulmonary veins bring oxygen-rich blood from the lungs. Purple is a map color. The blood itself is red.",
);
add(
  "Diaphragm",
  [0.63, -1, 0],
  1,
  "This muscle sits under your lungs. It moves downward when you breathe in, making more room in your chest.",
  "When the diaphragm contracts, it flattens. Chest volume increases, pressure inside the lungs drops and air flows in.",
);
add(
  "Optic nerves",
  [0.2, 3.1, 0.31],
  -1,
  "These two nerves carry messages from your eyes to your brain. Isolate them to see how their paths meet.",
  "Signals from the retinas travel along the optic nerves. At the optic chiasm, some fibers cross to the other side.",
);
add(
  "Esophagus",
  [0, 1, 0.02],
  -1,
  "This tube squeezes food down from your throat to your stomach.",
  "Waves of muscle contraction called peristalsis push a swallowed mouthful toward the stomach.",
);
add(
  "Rib cage",
  [0.94, 0.2, 0.83],
  1,
  "Your ribs curve around your chest to protect your heart and lungs.",
  "Ribs attach to the spine at the back. The rib cage protects chest organs while allowing the chest to expand during breathing.",
);
add(
  "Skull",
  [0.38, 3.6, 0.3],
  -1,
  "The bones of your skull form a hard case around your brain.",
  "The skull includes facial bones and the cranium, which surrounds the brain. Most skull bones meet at joints called sutures.",
);
add(
  "Spine",
  [0, -1, -0.45],
  -1,
  "A stack of bones supports your back and protects your spinal cord.",
  "Vertebrae surround the spinal canal. The spinal cord inside carries signals between the brain and much of the body.",
);
add(
  "Femurs",
  [0.88, -6.3, 0],
  1,
  "Each thigh has a long bone called a femur. It connects the hip to the knee.",
  "The rounded head of each femur fits into the hip socket. The lower end meets the tibia and kneecap at the knee.",
);
add(
  "Biceps",
  [-1.91, -0.65, 0.07],
  -1,
  "Bend your elbow and bring your hand toward your shoulder. Your biceps helps pull your forearm up.",
  "The biceps brachii helps flex the elbow and turn the palm upward. A tendon transfers its pull to the radius in the forearm.",
);
add(
  "Pectorals",
  [0.88, 0.3, 0.89],
  1,
  "Try bringing your arm across your chest. Your chest muscles help with that movement.",
  "Pectoralis major pulls the upper arm toward the body’s midline and helps rotate it inward.",
);
add(
  "Quadriceps",
  [1, -6, 0.1],
  1,
  "Straighten your knee while sitting. The muscles on the front of your thigh help lift your lower leg.",
  "The quadriceps group extends the knee. Its pull reaches the shin through the kneecap and patellar ligament.",
);
add(
  "Ureters",
  [0.65, -3, 0.04],
  1,
  "Two narrow tubes carry urine from your kidneys to your bladder.",
  "Smooth muscle in the walls of the ureters contracts in waves to move urine toward the bladder.",
);
add(
  "Bladder",
  [0, -4.1, 0.1],
  -1,
  "Your bladder stretches as it fills with urine. It stores urine until you go to the bathroom.",
  "A muscular wall expands as urine collects. During urination, the bladder contracts and urine exits through the urethra.",
);
add(
  "Pancreas",
  [0.24, -1.75, 0.2],
  1,
  "Your pancreas makes insulin, a message that helps many cells take sugar from the blood.",
  "Clusters of cells called islets release insulin and glucagon. These hormones help regulate blood glucose. Other cells make digestive enzymes.",
);
add(
  "Pituitary",
  [0, 3.09, 0.05],
  1,
  "This tiny gland just below your brain sends messages that help control growth.",
  "The pituitary releases growth hormone and signals that regulate other glands. The hypothalamus helps control these releases.",
);
add(
  "Adrenal glands",
  [-0.49, -1.55, -0.08],
  -1,
  "These glands sit on top of your kidneys. They release adrenaline to help you respond quickly to stress.",
  "The adrenal medulla releases adrenaline. The outer cortex makes other hormones, including cortisol and aldosterone.",
);
add(
  "Spleen",
  [0.86, -1.31, 0],
  1,
  "Your spleen checks the blood for germs and removes worn-out red blood cells.",
  "The spleen filters blood. Immune cells in its white pulp respond to invaders, while red pulp helps remove aging red blood cells.",
);
add(
  "Thymus",
  [0.08, 0.65, 0.51],
  -1,
  "Some of your body’s defenders, called T cells, learn their job in the thymus.",
  "T cells mature in the thymus. Selection helps build a population that can recognize threats while limiting attacks on the body’s own cells.",
);
add(
  "Epidermis",
  [-1.45, 1.03, 0.87],
  -1,
  "The outer layer of skin helps keep germs out and water in. Its surface slowly sheds old cells.",
  "The epidermis forms a protective barrier. It has no blood vessels and receives nutrients by diffusion from the dermis.",
);
add(
  "Dermis",
  [1.61, 0.03, 0.9],
  1,
  "The layer below the surface contains blood vessels, nerves and the roots of hairs.",
  "The dermis contains connective tissue, sensory nerve endings, blood vessels and glands. Collagen helps it resist stretching.",
);
add(
  "Sweat gland",
  [-0.9, -0.59, 1],
  -1,
  "A tiny coiled gland makes sweat. As sweat dries on your skin, it carries heat away.",
  "Eccrine sweat glands release fluid through ducts to the surface. Evaporation transfers heat away from the skin.",
);
add(
  "Uterus",
  [0, -0.22, 0.25],
  1,
  "The uterus is a hollow, muscular organ where a pregnancy can grow.",
  "The uterine lining thickens during the menstrual cycle. A developing embryo can implant in this lining.",
);
add(
  "Ovaries",
  [-1.65, 0.18, 0.02],
  -1,
  "Ovaries hold egg cells and make hormones. An ovary can release an egg into the area near a uterine tube.",
  "Ovaries produce hormones including estrogen and progesterone. The release of an egg from an ovary is called ovulation.",
);
add(
  "Uterine tubes",
  [1.27, 0.87, 0.02],
  1,
  "A tube on each side of the uterus helps move an egg toward it.",
  "Tiny moving cilia and muscle contractions help transport the egg. Fertilization usually occurs in a uterine tube.",
);
add(
  "Testes",
  [-0.18, -5.14, 0.52],
  -1,
  "The testes make sperm cells and a hormone called testosterone.",
  "Sperm form in tiny seminiferous tubules in the testes and mature in a coiled tube called the epididymis.",
);
add(
  "Sperm ducts",
  [0.77, -4.25, 0],
  1,
  "These tubes carry sperm away from the testes after the sperm mature.",
  "Each vas deferens transports sperm from the epididymis toward the ejaculatory duct. The model shows the paired pathways.",
);
add(
  "Prostate",
  [0, -4.39, -0.15],
  -1,
  "This small gland below the bladder makes part of the fluid that carries sperm.",
  "The prostate surrounds the first part of the urethra. Its secretions contribute to semen, the fluid that carries sperm.",
);
export function description(name, deep) {
  return deep ? organs[name][1] : basics[name];
}
