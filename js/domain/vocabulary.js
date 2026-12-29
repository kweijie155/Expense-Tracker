// The words that place a description in a category.

// What people call things: Singapore first, then the rest of Southeast Asia, then plain English.
// Each word belongs to one category.
const VOCAB = {
  food: `food meal meals breakfast brekkie brunch lunch dinner supper snack snacks makan dabao tapau takeaway
    hawker kopitiam foodcourt koufu foodfare kimly mamak restaurant resto cafe bistro canteen eatery buffet omakase
    kopi kopio kopic kopisi kosong teh tehc teho tehsi milo coffee latte cappuccino espresso mocha americano
    flatwhite tea matcha chai boba bubbletea koi liho gongcha chicha playmade drink drinks juice smoothie water
    grabfood gofood foodpanda deliveroo starbucks luckin toastbox yakun breadtalk mcdonalds mcdonald mcd macs kfc
    jollibee subway popeyes astons saizeriya sukiya yoshinoya pastamania haidilao putien ippudo sushiro
    pizza pasta sushi sashimi salmon ramen udon soba pho banhmi dimsum mala hotpot steamboat bbq kbbq mookata
    prata roti thosai naan briyani biryani nasi laksa mee meepok beehoon kwayteow noodle noodles rice porridge
    congee soup bkt satay sate rojak wanton wonton dumpling dumplings xiaolongbao burger burgers fries sandwich
    salad poke bento bread bakery croissant pastry cake tart donut doughnut cookie cookies chocolate chips
    biscuits dessert icecream gelato waffle chendol kaya toast steak chicken duck beef pork mutton fish prawn
    crab seafood fishball yongtaufoo ytf caifan zichar ckt durian tapas bakso mie
    thai japanese korean western italian mexican vietnamese`,
  groceries: `groceries grocery grocer fairprice ntuc giant coldstorage shengsiong redmart donki mustafa
    supermarket minimart market wetmarket hypermarket costco aeon lotus lotuss tesco bigc alfamart indomaret
    winmart coopmart puregold grabmart pandamart 7eleven cheers fruit fruits vegetable vegetables veg veggies
    meat eggs milk yogurt yoghurt cereal oats toiletries toothpaste toothbrush detergent tissue tissues diapers
    nappies shampoo household cleaning`,
  transport: `transport grab gojek tada ryde zig cdg comfort comfortdelgro taxi cab uber lyft bolt mrt lrt bus
    train ezlink simplygo transitlink concession petrol fuel diesel shell esso caltex spc sinopec parking
    carpark erp toll coe roadtax lta carwash servicing tyres tires car bluesg getgo anywheel hellobike bike
    bicycle scooter ferry ktm bts jeepney tricycle angkas ojek angkot xanh maxim motorbike commute fare`,
  bills: `bill bills fee fees rent rental mortgage hdb conservancy s&cc scc electricity gas utilities utility
    geneco senoko sembcorp singtel starhub m1 circles giga simba tpg myrepublic viewqwest broadband fibre
    fiber internet wifi phone mobile postpaid prepaid insurance premium aia prudential manulife aviva singlife
    fwd etiqa msig chubb netflix spotify disney hbo viu iqiyi youtube icloud chatgpt openai claude adobe canva
    notion dropbox subscription subscriptions membership childcare infantcare tuition school kindergarten
    enrichment loan instalment installment tax taxes iras levy helper maid aircon plumber electrician handyman
    cleaner`,
  shopping: `shopping shop uniqlo zara h&m cottonon muji daiso ikea courts harveynorman bestdenki challenger
    gaincity samsung sony lazada shopee amazon taobao qoo10 zalora temu shein aliexpress kinokuniya decathlon
    lovebonito charles&keith m&s pedro bata nike adidas puma clothes clothing shirt shirts tshirt pants jeans
    dress shoes sneakers bag wallet jewellery jewelry toys toy lego electronics gadget
    laptop charger cable headphones earphones powerbank furniture homeware decor chair sofa table mattress
    pillow bedsheet stationery books book magazine
    jacket coat suit sweater blouse sandal swimsuit underwear belt handbag backpack sunglasses umbrella perfume
    watch necklace earring bracelet lamp desk bed wardrobe shelf shelves bookshelf blanket curtain rug
    fridge refrigerator microwave oven airfryer kettle toaster blender vacuum dryer tv television monitor
    keyboard speaker camera drone kindle tablet iphone ipad macbook airpods earbuds`,
  health: `health clinic gp polyclinic hospital specialist a&e medical dental dentist orthodontist braces physio
    physiotherapy chiro chiropractor tcm acupuncture pharmacy guardian watsons unity medicine meds medication
    panadol vitamins supplements optician optometrist glasses spectacles lenses gym fitness activesg yoga
    pilates crossfit barre swim swimming therapy therapist counselling psychologist haircut barber salon hair
    hairdresser nails manicure pedicure facial spa massage waxing skincare cosmetics makeup sephora beauty
    dermatologist vaccine vaccination checkup screening xray doctor`,
  leisure: `leisure movie movies cinema film gv shaw cathay concert gig show theatre theater musical museum
    gallery exhibition zoo aquarium sentosa uss bowling karaoke ktv teoheng bar pub club clubbing beer beers
    heineken carlsberg guinness wine cocktail cocktails whisky soju games game gaming steam playstation ps5 psn
    nintendo xbox staycation klook tickets ticket golf climbing bouldering arcade
    timezone hobby hobbies camping diving ski festival party`,
  travel: `travel trip trips hotel hotels hostel airbnb resort holiday holidays vacation flight flights airline
    airfare airport scoot jetstar airasia sia changi agoda expedia tour tours passport luggage
    suitcase overseas abroad`,
  family: `family parents parent mum mom mummy mommy mother dad daddy father grandma grandpa grandparents ahma
    ahgong popo gonggong inlaws allowance`,
  gifts: `gift gifts present presents angbao angpao angpow hongbao redpacket flowers florist bouquet hamper
    donation donations charity zakat tithe offering`,
  other: `other others misc miscellaneous church temple pet pets vet petfood laundry drycleaning postage singpost courier
    ninjavan printing photocopy fine fines penalty summons`,
};
// Names longer than one word. They are checked before single words, so "grab food" wins over "grab".
const PHRASE_TEXT = {
  food: `chicken rice|cai fan|economy rice|economic rice|mixed rice|mixed veg|yong tau foo|char kway teow|
    bak kut teh|bak chor mee|fish soup|hor fun|mee goreng|nasi goreng|nasi lemak|roti prata|roti canai|
    teh tarik|carrot cake|ice kacang|egg tart|zi char|tze char|dim sum|ya kun|toast box|fun toast|coffee bean|
    coffee shop|flash coffee|flat white|food court|food republic|kopi o|teh o|kopi c|teh c|bubble tea|
    milk tea|fruit tea|fruit juice|bottled water|ice cream|grab food|go food|burger king|shake shack|
    pizza hut|tim hortons|old chang kee|mr bean|din tai fung|genki sushi|sushi express|pepper lunch|
    comfort food|fine dining|banh mi|ca phe|pad thai|som tam|salad bar|hot pot|protein bar|snack bar|
    granola bar|cereal bar|club sandwich`,
  groceries: `cold storage|sheng siong|don don donki|prime supermarket|wet market|grab mart|panda mart|
    7 eleven|seven eleven|toilet paper|sari sari|ntuc fairprice|cs fresh|hao mart`,
  transport: `ez link|road tax|car wash|car park|car rental|grab car|grab ride|grab bike|grab taxi|
    grab hitch|gas station|petrol station|blue sg|get go|comfort delgro|bus fare|train fare|xanh sm|
    tuk tuk|xe om|school bus`,
  bills: `sp group|sp services|sp digital|town council|city energy|phone bill|water bill|mobile plan|
    circles life|youtube premium|apple music|apple tv|google one|google storage|microsoft 365|office 365|
    amazon prime|disney plus|school fees|school fee|property tax|income tax|annual fee|great eastern|
    ntuc income|pacific light|tuas power|keppel electric|helper salary|maid levy|aircon servicing|
    house cleaning`,
  joint: `joint account|joint acct|joint a/c|joint savings|transfer to joint|top up joint`,
  shopping: `charles & keith|love bonito|cotton on|harvey norman|best denki|gain city|apple store|
    tiktok shop|new balance|h & m|marks & spencer|phone case|new phone|phone repair|power bank|
    water bottle|school supplies|air fryer|air purifier|rice cooker|coffee machine|coffee maker|washing machine|
    hair dryer`,
  health: `a & e|eye check|eye test|contact lenses|contact lens|hair cut|gym membership|health screening|
    thai massage|foot massage|dental cleaning|medical check`,
  leisure: `golden village|universal studios|bird park|river wonders|night safari|escape room|
    gardens by the bay|theme park|water park|teo heng|cable car`,
  travel: `trip com|booking com|singapore airlines|travel insurance|airport transfer|hotel booking`,
  family: `parents allowance|allowance for parents|pocket money|family support|in laws`,
  gifts: `gift card|birthday gift|birthday present|wedding gift|ang bao|ang pao|ang pow|red packet|hong bao`,
  other: `pet food|dry cleaning`,
};
// Shops that sell everything, and words that only hint. A more specific word in the same description wins.
export const WEAK = new Set(
  `grab gojek shopee lazada amazon taobao qoo10 temu aliexpress mustafa shop shops market markets mobile phone
   phones iphone ipad macbook watch desk bed premium fee fees membership trip trips ticket tickets book books
   thai japanese korean western italian mexican vietnamese`.trim().split(/\s+/)
);
// "Grab to the clinic" is a ride, wherever it went.
export const RIDE = /(?:^| )(?:grab|gojek|tada|ryde|zig|taxi|cab|uber|cdg|comfort) (?:to|from|home|back)(?: |$)/;

export const VOCAB_MAP = new Map();
for (const [cat, words] of Object.entries(VOCAB)) {
  for (const w of words.trim().split(/\s+/)) if (w && !VOCAB_MAP.has(w)) VOCAB_MAP.set(w, cat);
}
export const PHRASES = Object.entries(PHRASE_TEXT)
  .flatMap(([cat, list]) => list.split('|').map((p) => [p.trim(), cat]))
  .filter(([p]) => p)
  .sort((a, b) => b[0].length - a[0].length);
export const FUZZY = [...VOCAB_MAP.keys()].filter((w) => w.length >= 5 && /^[a-z]+$/.test(w));

export const STOP = new Set(
  `the and for with from per via some new old big small more less plus extra pcs set pack this that our his her
   their you home office work friend friends family mum mom dad wife husband kids son daughter team colleagues
   centre center today yesterday week month night morning evening afternoon weekend`.trim().split(/\s+/)
);
