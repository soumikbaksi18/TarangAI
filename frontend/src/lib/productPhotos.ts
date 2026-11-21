/**
 * Product photos in /public/products/<sku>.jpg, with their licences.
 * Packaged goods: Open Food Facts (CC BY-SA). Fresh produce and staples: Wikimedia Commons.
 * Regenerate with the image script rather than editing by hand.
 */
export interface ProductPhoto {
  /** packs sit whole on a white tile; produce fills it */
  fit: "cover" | "contain";
  title: string;
  source: string;
  license: string;
  author: string;
}

export const PRODUCT_PHOTOS: Record<string, ProductPhoto> = {
  "BEV001": {
    "fit": "contain",
    "title": "COCA-COLA SERVICES SA/NV Coca-Cola Original",
    "source": "https://world.openfoodfacts.org/product/5449000000996",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV002": {
    "fit": "contain",
    "title": "Pepsi Pepsi",
    "source": "https://world.openfoodfacts.org/product/8902080104581",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV003": {
    "fit": "contain",
    "title": "Thums Up Thums up",
    "source": "https://world.openfoodfacts.org/product/8901764042911",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV004": {
    "fit": "contain",
    "title": "Coca-Cola, Sprite Sprite",
    "source": "https://world.openfoodfacts.org/product/8901764032912",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV005": {
    "fit": "contain",
    "title": "Frooti Frooti 125ml",
    "source": "https://world.openfoodfacts.org/product/8902579001360",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV006": {
    "fit": "contain",
    "title": "Bisleri Bisleri 1ltr MADE IN INDIA",
    "source": "https://world.openfoodfacts.org/product/8906017290040",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV007": {
    "fit": "contain",
    "title": "Brooke Bond, Unilever Brooke Bond Red Label NaturalCare",
    "source": "https://world.openfoodfacts.org/product/8901030882548",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "BEV008": {
    "fit": "contain",
    "title": "Nescafé NESCAFE classic",
    "source": "https://world.openfoodfacts.org/product/89009758",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "CHO001": {
    "fit": "contain",
    "title": "Cadbury, Dairy Milk dairy milk",
    "source": "https://world.openfoodfacts.org/product/7622202334009",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "CHO002": {
    "fit": "contain",
    "title": "KitKat, Nestle nutrition Kitkat mini chocolate coated wafer",
    "source": "https://world.openfoodfacts.org/product/8901058005233",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "CHO003": {
    "fit": "contain",
    "title": "Cadbury 5 Star Chocolate Bar",
    "source": "https://world.openfoodfacts.org/product/7622202318078",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "CHO004": {
    "fit": "contain",
    "title": "Cadbury Eclairs Classic Chocolate Bag",
    "source": "https://world.openfoodfacts.org/product/7622210117779",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "CHO005": {
    "fit": "contain",
    "title": "Cadbury Gems",
    "source": "https://world.openfoodfacts.org/product/7622202216695",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "DRY001": {
    "fit": "contain",
    "title": "Amul, Amul taaza Amul Taaza Milky Milk",
    "source": "https://world.openfoodfacts.org/product/8901262260121",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "DRY002": {
    "fit": "contain",
    "title": "Amul amul masti dahi",
    "source": "https://world.openfoodfacts.org/product/8901262200677",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "DRY003": {
    "fit": "contain",
    "title": "Amul malai paneer fresh",
    "source": "https://world.openfoodfacts.org/product/8901262180115",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "DRY004": {
    "fit": "contain",
    "title": "Amul Amul Pasteurized Butter",
    "source": "https://world.openfoodfacts.org/product/8901262010016",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "DRY005": {
    "fit": "cover",
    "title": "Making an Omelet (Unsplash)",
    "source": "https://commons.wikimedia.org/wiki/File:Making_an_Omelet_(Unsplash).jpg",
    "license": "CC0",
    "author": "Caroline Attwood carolineattwood"
  },
  "DRY006": {
    "fit": "cover",
    "title": "Transparent Slice of Sara Lee white whole grain bread in the Franklin Farm section of Oak Hill, Fairfax County, Virginia",
    "source": "https://commons.wikimedia.org/wiki/File:Transparent_Slice_of_Sara_Lee_white_whole_grain_bread_in_the_Franklin_Farm_section_of_Oak_Hill,_Fairfax_County,_Virginia.png",
    "license": "CC BY-SA 4.0",
    "author": "User:Famartin"
  },
  "FRT001": {
    "fit": "cover",
    "title": "Banana bunch",
    "source": "https://commons.wikimedia.org/wiki/File:Banana_bunch.jpeg",
    "license": "CC BY 3.0",
    "author": "NW Indian Language Institute (NW Indian Language Institute (talk))"
  },
  "FRT002": {
    "fit": "cover",
    "title": "Red Apple",
    "source": "https://commons.wikimedia.org/wiki/File:Red_Apple.jpg",
    "license": "CC BY 2.0",
    "author": "Abhijit Tembhekar from Mumbai, India"
  },
  "FRT003": {
    "fit": "cover",
    "title": "Mandarin Oranges (Citrus Reticulata)",
    "source": "https://commons.wikimedia.org/wiki/File:Mandarin_Oranges_(Citrus_Reticulata).jpg",
    "license": "CC BY-SA 3.0",
    "author": "Joe Ravi"
  },
  "FRT004": {
    "fit": "cover",
    "title": "Alphonso mango with spongy seed",
    "source": "https://commons.wikimedia.org/wiki/File:Alphonso_mango_with_spongy_seed.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Ashwin Baindur"
  },
  "HH001": {
    "fit": "cover",
    "title": "Aleppo soap 01",
    "source": "https://commons.wikimedia.org/wiki/File:Aleppo_soap_01.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Bernard Gagnon"
  },
  "HH002": {
    "fit": "cover",
    "title": "Plastic spoon n Laundry detergent n Washing powder in white",
    "source": "https://commons.wikimedia.org/wiki/File:Plastic_spoon_n_Laundry_detergent_n_Washing_powder_in_white.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Lebacno"
  },
  "HH003": {
    "fit": "cover",
    "title": "Vitis Dentaid toothpaste tube, Hillegersberg, Rotterdam (2021) 01",
    "source": "https://commons.wikimedia.org/wiki/File:Vitis_Dentaid_toothpaste_tube,_Hillegersberg,_Rotterdam_(2021)_01.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Donald Trung Quoc Don (Chữ Hán: 徵國單) - Wikimedia Commons - © CC BY-SA 4.0 International.(Want to use this image?)Origina"
  },
  "HH004": {
    "fit": "cover",
    "title": "Safety matches Vulcan Superior Safety Matches Bicolor",
    "source": "https://commons.wikimedia.org/wiki/File:Safety_matches_Vulcan_Superior_Safety_Matches_Bicolor.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Agnat"
  },
  "HH005": {
    "fit": "cover",
    "title": "Incense sticks in bangalore",
    "source": "https://commons.wikimedia.org/wiki/File:Incense_sticks_in_bangalore.jpg",
    "license": "CC BY 2.0",
    "author": "Meanest Indian"
  },
  "SNK001": {
    "fit": "contain",
    "title": "Lay's Lays Classics Salted 20rs",
    "source": "https://world.openfoodfacts.org/product/8901491101837",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SNK002": {
    "fit": "contain",
    "title": "Lay's Lays India's Magic Masala",
    "source": "https://world.openfoodfacts.org/product/8901491503020",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SNK003": {
    "fit": "contain",
    "title": "Kurkure Puffcorn",
    "source": "https://world.openfoodfacts.org/product/8901491366052",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SNK004": {
    "fit": "contain",
    "title": "Parle Parle-G Biscuit",
    "source": "https://world.openfoodfacts.org/product/8901719134845",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SNK005": {
    "fit": "contain",
    "title": "Britannia bourbon",
    "source": "https://world.openfoodfacts.org/product/8901063139329",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SNK006": {
    "fit": "contain",
    "title": "Haldiram's Aloo Bhujia Sev",
    "source": "https://world.openfoodfacts.org/product/8904004400731",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SNK007": {
    "fit": "contain",
    "title": "Maggi 2-minute noodles masala taste",
    "source": "https://world.openfoodfacts.org/product/8901058023787",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "SPC001": {
    "fit": "cover",
    "title": "Curcuma longa roots",
    "source": "https://commons.wikimedia.org/wiki/File:Curcuma_longa_roots.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Simon A. Eugster"
  },
  "SPC002": {
    "fit": "cover",
    "title": "BolivianChilePowder2",
    "source": "https://commons.wikimedia.org/wiki/File:BolivianChilePowder2.JPG",
    "license": "CC BY-SA 3.0",
    "author": "User JoeCarrasco on en.wikipedia"
  },
  "SPC003": {
    "fit": "cover",
    "title": "Garam Masala 1",
    "source": "https://commons.wikimedia.org/wiki/File:Garam_Masala_1.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Gaurav Dhwaj Khadka"
  },
  "SPC004": {
    "fit": "cover",
    "title": "Seeds of Cumin",
    "source": "https://commons.wikimedia.org/wiki/File:Seeds_of_Cumin.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Sanjay Acharya"
  },
  "STP001": {
    "fit": "cover",
    "title": "Masoori Rice (5193854729)",
    "source": "https://commons.wikimedia.org/wiki/File:Masoori_Rice_(5193854729).jpg",
    "license": "CC BY 2.0",
    "author": "Leslie Seaton from Seattle, WA, USA"
  },
  "STP002": {
    "fit": "cover",
    "title": "Long grain rice",
    "source": "https://commons.wikimedia.org/wiki/File:Long_grain_rice.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Gaurav Dhwaj Khadka"
  },
  "STP003": {
    "fit": "cover",
    "title": "Atta flour",
    "source": "https://commons.wikimedia.org/wiki/File:Atta_flour.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Nga Ahorangi"
  },
  "STP004": {
    "fit": "cover",
    "title": "Straucherbsen (Toor Dal) in einem indischen Supermarkt",
    "source": "https://commons.wikimedia.org/wiki/File:Straucherbsen_(Toor_Dal)_in_einem_indischen_Supermarkt.jpeg",
    "license": "Public domain",
    "author": "Dahivada (Diskussion) 10:37, 1. Jun. 2016 (CEST)"
  },
  "STP005": {
    "fit": "cover",
    "title": "Moong Dal",
    "source": "https://commons.wikimedia.org/wiki/File:Moong_Dal.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Sudeshna Banerjee"
  },
  "STP006": {
    "fit": "cover",
    "title": "A mix of split lentils, masoor dal India",
    "source": "https://commons.wikimedia.org/wiki/File:A_mix_of_split_lentils,_masoor_dal_India.jpg",
    "license": "CC BY-SA 2.0",
    "author": "jasleen_kaur from USA"
  },
  "STP007": {
    "fit": "cover",
    "title": "Bowl of white sugar",
    "source": "https://commons.wikimedia.org/wiki/File:Bowl_of_white_sugar.jpg",
    "license": "CC BY 3.0",
    "author": "Douglas P Perkins"
  },
  "STP008": {
    "fit": "contain",
    "title": "Tata Tata Salt",
    "source": "https://world.openfoodfacts.org/product/8904043901015",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "STP009": {
    "fit": "contain",
    "title": "fortune refined sunflower oil",
    "source": "https://world.openfoodfacts.org/product/8906007280242",
    "license": "CC BY-SA 3.0",
    "author": "Open Food Facts contributors"
  },
  "STP010": {
    "fit": "cover",
    "title": "Dune Aura Mustard oil bottle picture",
    "source": "https://commons.wikimedia.org/wiki/File:Dune_Aura_Mustard_oil_bottle_picture.jpg",
    "license": "CC BY 4.0",
    "author": "Dunesaura"
  },
  "STP011": {
    "fit": "cover",
    "title": "Poha",
    "source": "https://commons.wikimedia.org/wiki/File:Poha.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Sanjay Acharya, aka Sanjay ach at en.wikipedia"
  },
  "STP012": {
    "fit": "cover",
    "title": "Sa semolina far",
    "source": "https://commons.wikimedia.org/wiki/File:Sa_semolina_far.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Sanjay ach"
  },
  "VEG001": {
    "fit": "cover",
    "title": "Tomato je",
    "source": "https://commons.wikimedia.org/wiki/File:Tomato_je.jpg",
    "license": "CC BY-SA 3.0",
    "author": "Softeis"
  },
  "VEG002": {
    "fit": "cover",
    "title": "Red Onion on White",
    "source": "https://commons.wikimedia.org/wiki/File:Red_Onion_on_White.JPG",
    "license": "CC BY-SA 3.0",
    "author": "Colin"
  },
  "VEG003": {
    "fit": "cover",
    "title": "Russet potato cultivar with sprouts",
    "source": "https://commons.wikimedia.org/wiki/File:Russet_potato_cultivar_with_sprouts.jpg",
    "license": "Public domain",
    "author": "ZooFari"
  },
  "VEG004": {
    "fit": "cover",
    "title": "VitorJubini MercadoDaVilaRubim Vitoria ES (39182859020) (square crop)",
    "source": "https://commons.wikimedia.org/wiki/File:VitorJubini_MercadoDaVilaRubim_Vitoria_ES_(39182859020)_(square_crop).jpg",
    "license": "Public domain",
    "author": "MTur Destinos"
  },
  "VEG005": {
    "fit": "cover",
    "title": "Ginger Root (179871501)",
    "source": "https://commons.wikimedia.org/wiki/File:Ginger_Root_(179871501).jpeg",
    "license": "CC BY 3.0",
    "author": "Mark Turnauckas"
  },
  "VEG006": {
    "fit": "cover",
    "title": "Garlic bulbs and cloves",
    "source": "https://commons.wikimedia.org/wiki/File:Garlic_bulbs_and_cloves.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Ivar Leidus"
  },
  "VEG007": {
    "fit": "cover",
    "title": "Bunches of coriander leaves",
    "source": "https://commons.wikimedia.org/wiki/File:Bunches_of_coriander_leaves.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Kpsudeep"
  },
  "VEG008": {
    "fit": "cover",
    "title": "Cabbage and cross section on white",
    "source": "https://commons.wikimedia.org/wiki/File:Cabbage_and_cross_section_on_white.jpg",
    "license": "GFDL 1.2",
    "author": "fir0002  flagstaffotos [at] gmail.com\n\t\tCanon 20D + Sigma 150mm f/2.8"
  },
  "VEG009": {
    "fit": "cover",
    "title": "Vegetable-Carrot-Bundle-wStalks",
    "source": "https://commons.wikimedia.org/wiki/File:Vegetable-Carrot-Bundle-wStalks.jpg",
    "license": "Public domain",
    "author": "Evan-Amos"
  },
  "VEG010": {
    "fit": "cover",
    "title": "Cauliflower 2",
    "source": "https://commons.wikimedia.org/wiki/File:Cauliflower_2.jpg",
    "license": "CC BY-SA 4.0",
    "author": "Tiia Monto"
  },
  "VEG011": {
    "fit": "cover",
    "title": "Lemon",
    "source": "https://commons.wikimedia.org/wiki/File:Lemon.jpg",
    "license": "CC BY-SA 2.5",
    "author": "André Karwath aka Aka"
  },
  "VEG012": {
    "fit": "cover",
    "title": "Solanum melongena 24 08 2012 (1)",
    "source": "https://commons.wikimedia.org/wiki/File:Solanum_melongena_24_08_2012_(1).JPG",
    "license": "CC BY-SA 3.0",
    "author": "Joydeep"
  },
  "VEG013": {
    "fit": "cover",
    "title": "Okra-pods, photo from The Encyclopedia of Food by Artemas Ward",
    "source": "https://commons.wikimedia.org/wiki/File:Okra-pods,_photo_from_The_Encyclopedia_of_Food_by_Artemas_Ward.jpg",
    "license": "Public domain",
    "author": "Artemas Ward"
  }
};

export const productPhoto = (sku: string) => (PRODUCT_PHOTOS[sku] ? `/products/${sku}.jpg` : null);
