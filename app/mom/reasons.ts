// Edit this file to change what's in the jar.
export const MOM = "Zosia"; // what you call her, shown in the title
export const FROM = "Benji";
export const SAMPLE = false; // set to false once the real reasons are in

export const REASONS: string[] = [
  "You always had music in the house: your practising, your students coming round, and you making me learn piano (and violin, which didn't stick).",
  "You're so passionate about your students, as if they were your own kids.",
  "You always make Dad and me feel loved and cared for on special occasions.",
  "You make joking around really easy, no matter the situation.",
  "You're a forever learner who always wants to get better, and I've inherited that from you.",
  "You see the good in all the people around you.",
  "You love my friends (sometimes more than me).",
  "You're insanely good at knick-knack gifts.",
  "Your one-of-a-kind personality pulls everyone into your orbit.",
  "You've got a charm people sometimes mistake for weird.",
  "You've carved an insanely successful path that one can only admire.",
  "You connect with the world in a way most people never do.",
  "You've done so much for Dad over the many decades.",
  "If I had siblings, you'd make them feel loved all the same.",
  "You always give new tech a go.",
  "You're my favorite mother.",
  "You care about people when they least expect it.",
  "Your care for Gina inspires me.",
  "You're an insanely hard worker, almost to a fault.",
  "You don't settle for mediocre outcomes.",
  "You make people feel like they matter, even when they don't feel like they do.",
  "You're filled with joy and positivity, all the time.",
  "Your enthusiasm is contagious.",
  "You make me feel incredibly lucky to have been born into this household.",
  "You make some mean chicken hearts.",
  "You will (emphasis on will) learn Chinese if you put your heart into it.",
  "You have a parasocial relationship with the moon.",
  "You rarely let your mood affect the people you love.",
  "You have a strong moral compass.",
  "You want people to do their best.",
  "You were right there with me when I was going through it.",
  "Your openness about mental health has brought us closer together.",
  "You're a good judge of my girlfriends.",
  "You don't care what I do, you just want to see me happy.",
  "You cared immensely for Ursula.",
  "You love your family no matter what.",
  "You forgive people more easily than most.",
  "You never take what you have for granted.",
  "You've succeeded at co-parenting a very troublesome child.",
  "You make me feel like the luckiest son in the world.",
  "You and Dad make a power couple.",
  "You stand up for what you believe in.",
  "You always find time to give back to people.",
  "You love sharing stories, but it's never all about you.",
  "You speak up when something's bothering you.",
  "You kept a high bar for me while never forcing me into anything.",
  "You exposed me to so many different cultures, foods and lifestyles growing up.",
  "You want to stay connected to your roots.",
  "You're not afraid of what people think of you.",
  "You're an incredible speech writer, and you know how to tug at people's heartstrings.",
  "You put on some killer concerts.",
  "You always go above and beyond, whether it's setting up birthdays, putting on concerts or anything you put your mind to.",
  "You always want to try new things.",
  "You never find a reason not to slip in a playful joke.",
  "Sometimes you lead with your heart, even over your head.",
  "You've made all my friends feel loved.",
  "You always have so much energy to get up and do it.",
  "You never make me feel like I'm less than I am.",
  "You worry about me even when you don't have to.",
  "You're never overbearing, and you've never made me feel scared.",
  "You've never missed an important day of mine.",
  "You've always loved good food."
];

// Always comes out last, after all the others.
export const CLOSER = "You've given me some of the fondest and most memorable experiences of my life, and I'm forever grateful for that. I'm so glad we got to spend so much time together, and I know we'll make so many more memories in the next few years. I'm excited to be an even bigger part of your life now, more than ever.";

// A polaroid drops out with every PHOTO_EVERY-th note (2, 4, 6 ...), in this order.
// Put the files in public/mom/photos/. Edit captions freely or delete a line.
export const PHOTO_EVERY = 2;

// Background song from Spotify, started on her first tap of the jar ("" for none).
// Visitors not signed in to Spotify may only hear a 30-second preview.
// Played in order, one after another. `alt` stands in if a track won't play where she is.
export const SONGS: { uri: string; alt?: string }[] = [
  { uri: "spotify:track:3U5JVgI2x4rDyHGObzJfNf" }, // Unwritten, Natasha Bedingfield
  { uri: "spotify:track:6eiRFdTx81hfWjvXCh3skM" }, // Polka dziadek, Pawel Sobota (accordion)
  { uri: "spotify:track:6UpnIAwDBvhkQmtPqcV1TA" }, // Beethoven, Ode to Joy from Symphony No. 9, Solti and the LSO
  { uri: "spotify:track:7qtM492xyqdbh2vt5vBKaD", alt: "spotify:track:1X5rFntSS49V3u3skEsScv" }, // 好久不見, Eason Chan (alt: Shan Yichun's cover)
];
export const SONG = SONGS[0]?.uri ?? "";
export const PHOTOS: [src: string, caption: string][] = [
  ["/mom/photos/2022-07-radio-city-day.jpg", "Radio City in the sun, 2022"],
  ["/mom/photos/2019-12-xmas-tree.jpg", "Under the big tree, Dec 2019"],
  ["/mom/photos/2021-08-lakeside-hug.jpg", "Lakeside hug, Aug 2021"],
  ["/mom/photos/2023-12-christmas-shop.jpg", "Christmas lights, Dec 2023"],
  ["/mom/photos/2021-07-hammock.jpg", "Hammock days, summer 2021"],
  ["/mom/photos/2020-12-snap-mirror-hug.jpg", "All dressed up"],
  ["/mom/photos/2024-07-nyc-rooftop.jpg", "Up on the rooftop, NYC"],
  ["/mom/photos/2023-03-grand-central.jpg", "Grand Central, March 2023"],
  ["/mom/photos/2024-07-fishing.jpg", "Gone fishing, July 2024"],
  ["/mom/photos/2024-12-christmas.jpg", "Christmas Eve, 2024"],
  ["/mom/photos/2023-07-hudson-bikes.jpg", "Bike day by the Hudson, 2023"],
  ["/mom/photos/2021-09-shopping-wave.jpg", "Hi from Marshalls!"],
  ["/mom/photos/2024-04-radio-city.jpg", "Jacob Collier at Radio City"],
  ["/mom/photos/2026-11-neon-street.jpg", "Neon nights, Nov 2026"],
  ["/mom/photos/2024-autumn-pink-beanie.jpg", "Pink hat, fall walk"],
  ["/mom/photos/2019-12-mirror-hug.jpg", "Christmas Eve, 2019"],
  ["/mom/photos/snap-glasses-filter.jpg", "Matching glasses"],
  ["/mom/photos/2021-10-cabin-autumn.jpg", "Fall colours, 2021"],
  ["/mom/photos/2025-09-green-dress.jpg", "All smiles, Sept 2025"],
  ["/mom/photos/2021-08-lake.jpg", "Lake day, Aug 2021"],
  ["/mom/photos/young-christmas-suits.jpg", "All suited up for Christmas"],
  ["/mom/photos/2024-12-red-sweater.jpg", "Christmas Eve cheers"],
  ["/mom/photos/2025-12-red-door.jpg", "Holiday visit, Dec 2025"],
  ["/mom/photos/2021-11-grocery-tour.jpg", "Grocery adventure, Nov 2021"],
  ["/mom/photos/2024-04-radio-city-night.jpg", "Radio City lights, 2024"],
  ["/mom/photos/2025-09-night-trio.jpg", "Night out, Sept 2025"],
  ["/mom/photos/2026-04-big-shirt.jpg", "That shirt, April 2026"],
];
